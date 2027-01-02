export default function Plank({ children, ...props }) {
  return (
    <button type="button" className="plank" {...props}>
      {children}
    </button>
  );
}
