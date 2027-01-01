// jsdom has no canvas. The scenery skips drawing when there is no context.
HTMLCanvasElement.prototype.getContext = () => null;
