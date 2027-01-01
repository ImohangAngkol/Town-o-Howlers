// Abby's village painting behind every page. Dimmed where text sits on top of it.
export default function Scene({ dimmed = false }) {
  return (
    <div className={dimmed ? "scene scene--dimmed" : "scene"} aria-hidden="true">
      <img className="scene__painting" src="/images/menu.png" width="1900" height="1080" alt="" />
    </div>
  );
}
