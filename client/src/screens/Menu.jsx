import Plank from "../ui/Plank.jsx";

const ITEMS = ["Create Room", "Join Room", "How to Play", "Role Cards", "Settings"];

// `opener` is the button that led to the page just closed. It gets the focus back.
export default function Menu({ notice, opener, onSelect }) {
  return (
    <div className="menu">
      <main className="menu__column">
        <h1 className="menu__title">
          <img src="/title.svg" width="620" height="320" alt="Town o Howlers" />
        </h1>
        <nav className="menu__list" aria-label="Main menu">
          {ITEMS.map((label) => (
            <Plank key={label} autoFocus={label === opener} onClick={() => onSelect(label)}>
              {label}
            </Plank>
          ))}
        </nav>
        <p className="menu__notice" role="status">
          {notice}
        </p>
      </main>
      <footer className="menu__credit">
        Art by <b>Abby</b>
      </footer>
    </div>
  );
}
