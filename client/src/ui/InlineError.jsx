export default function InlineError({ id, children }) {
  return (
    <p className="error" id={id} role="alert">
      {children}
    </p>
  );
}
