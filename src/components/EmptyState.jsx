/** @param {any} props */
export default function EmptyState({ title, description, action, icon: Icon }) {
  return (
    <div className="empty-state pm-empty flex flex-col items-center justify-center text-center px-6">
      {Icon && (
        <div className="pm-empty-icon w-14 h-14 rounded-2xl grid place-items-center bg-foreground/[0.05] text-muted-foreground mb-4">
          <Icon aria-hidden="true" size={24} />
        </div>
      )}
      {title && (
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      )}
      {description && (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground max-w-sm">{description}</p>
      )}
      {action && <div className="pm-empty-action mt-5">{action}</div>}
    </div>
  );
}