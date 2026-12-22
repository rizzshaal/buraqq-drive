export default function StatisticCard({ label, value, icon: Icon = null, accent = false }) {
  return (
    <div className={`stat-card ${accent ? 'accent' : ''}`}>
      <div className="stat-label">
        <span>{label}</span>
        {Icon && <Icon size={15} />}
      </div>
      <div className="stat-value">{value}</div>
    </div>
  );
}
