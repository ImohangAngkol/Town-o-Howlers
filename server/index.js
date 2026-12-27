import { createApp } from "./app.js";

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
const server = createApp();
server.http.listen(port, host, () => {
  console.log(`Town o Howlers lobby running at http://${host}:${server.http.address().port}`);
});
process.once("SIGINT", () => server.close());
process.once("SIGTERM", () => server.close());
