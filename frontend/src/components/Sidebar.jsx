export default function Sidebar({ title, items, activeKey, onSelect }) {
  return (
    <aside className="sidebar" aria-label={title}>
      <div className="sidebar-label">{title}</div>
      <div className="sidebar-nav">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              className={`sidebar-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(item.key)}
            >
              {Icon && <Icon size={17} />}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
