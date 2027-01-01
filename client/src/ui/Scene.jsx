// Abby's village painting behind every page. `shade` darkens it for the match or the card gallery.
export default function Scene({ shade }) {
  return (
    <div className={shade ? `scene scene--${shade}` : "scene"} aria-hidden="true">
      <img className="scene__painting" src="/images/menu.png" width="1900" height="1080" alt="" />
    </div>
  );
}
