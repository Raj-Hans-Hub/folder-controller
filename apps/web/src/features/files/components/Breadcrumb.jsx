export default function Breadcrumb({ currentPath, onNavigate }) {
  // currentPath: "" for root, "subfolder", "subfolder/deeper", etc.
  const segments = currentPath
    ? currentPath.split(/[\\/]/).filter((s) => s.length > 0)
    : [];

  const handleClick = (index) => {
    // index = -1 → root
    if (index === -1) {
      onNavigate('');
      return;
    }
    const newPath = segments.slice(0, index + 1).join('/');
    onNavigate(newPath);
  };

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center gap-1 text-sm text-gray-600 flex-wrap"
    >
      <button
        onClick={() => handleClick(-1)}
        className={`px-2 py-1 rounded hover:bg-gray-100 ${
          segments.length === 0 ? 'font-semibold text-gray-900' : ''
        }`}
      >
        🏠 Root
      </button>

      {segments.map((seg, idx) => {
        const isLast = idx === segments.length - 1;
        return (
          <span key={idx} className="flex items-center gap-1">
            <span className="text-gray-400">/</span>
            <button
              onClick={() => handleClick(idx)}
              className={`px-2 py-1 rounded hover:bg-gray-100 ${
                isLast ? 'font-semibold text-gray-900' : ''
              }`}
            >
              {seg}
            </button>
          </span>
        );
      })}
    </nav>
  );
}