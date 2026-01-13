import { NextResponse } from 'next/server';
import { readFileSync, existsSync, statSync, readdirSync } from 'fs';
import { execSync } from 'child_process';
import { DATA_DIR } from '@/lib/constants';
import path from 'path';

function findLatestLogFile(): string | null {
  const logsDir = path.join(DATA_DIR, 'logs');
  if (!existsSync(logsDir)) {
    return null;
  }

  try {
    const files = readdirSync(logsDir)
      .filter(f => f.endsWith('_server.log'))
      .map(f => ({
        name: f,
        path: path.join(logsDir, f),
        mtime: statSync(path.join(logsDir, f)).mtime.getTime()
      }))
      .sort((a, b) => b.mtime - a.mtime);

    return files.length > 0 ? files[0].path : null;
  } catch {
    return null;
  }
}

function readLastLines(filePath: string, numLines: number): string[] {
  if (!existsSync(filePath)) {
    return [];
  }

  try {
    const output = execSync(`tail -n ${numLines} "${filePath}"`, { encoding: 'utf-8' });
    return output.split('\n').filter(line => line.trim());
  } catch {
    // Fallback: read entire file and get last lines
    try {
      const content = readFileSync(filePath, 'utf-8');
      const lines = content.split('\n').filter(line => line.trim());
      return lines.slice(-numLines);
    } catch {
      return [];
    }
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const lines = parseInt(searchParams.get('lines') || '100', 10);
    const follow = searchParams.get('follow') === 'true';

    const logFile = findLatestLogFile();
    const logFileName = logFile ? path.basename(logFile) : 'No log file found';

    // For SSE streaming (live logs)
    if (follow) {
      const encoder = new TextEncoder();

      const stream = new ReadableStream({
        start(controller) {
          // Send initial logs
          if (logFile) {
            const initialLogs = readLastLines(logFile, 50);
            for (const line of initialLogs) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ line })}\n\n`));
            }
          }

          // For true streaming, we'd use tail -f
          // But Next.js API routes have limitations with long-running streams
          // So we'll use polling on the client side instead
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }

    // Regular request - return last N lines
    const logs = logFile ? readLastLines(logFile, lines) : [];

    let fileSize = 0;
    if (logFile && existsSync(logFile)) {
      fileSize = statSync(logFile).size;
    }

    return NextResponse.json({
      logs,
      file: logFileName,
      lineCount: logs.length,
      fileSize,
    });
  } catch (error) {
    console.error('Error reading logs:', error);
    return NextResponse.json(
      { error: 'Failed to read logs' },
      { status: 500 }
    );
  }
}
