'use client';

interface MetricsCardProps {
  title: string;
  value: number;
  max: number;
  unit: string;
  subtitle?: string;
  isLoading: boolean;
  colorClass: string;
}

export function MetricsCard({
  title,
  value,
  max,
  unit,
  subtitle,
  isLoading,
  colorClass,
}: MetricsCardProps) {
  const percentage = Math.min((value / max) * 100, 100);

  if (isLoading) {
    return (
      <div className="bg-slate-800 rounded-xl p-6 animate-pulse">
        <div className="h-5 bg-slate-700 rounded w-24 mb-4"></div>
        <div className="h-8 bg-slate-700 rounded w-20 mb-3"></div>
        <div className="h-2 bg-slate-700 rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="bg-slate-800 rounded-xl p-6">
      <h3 className="text-sm font-medium text-slate-400 mb-2">{title}</h3>
      <div className="flex items-baseline gap-1 mb-3">
        <span className="text-3xl font-bold text-white">{value}</span>
        <span className="text-lg text-slate-400">{unit}</span>
      </div>
      <div className="h-2 bg-slate-700 rounded-full overflow-hidden mb-2">
        <div
          className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {subtitle && (
        <p className="text-xs text-slate-500">{subtitle}</p>
      )}
    </div>
  );
}
