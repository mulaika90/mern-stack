const clients = new Set();

function send(client, event, payload) {
  if (client.response.writableEnded || client.response.destroyed) return;
  client.response.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function publish(room, event, payload) {
  for (const client of clients) {
    const matchesRoom = room === "admins"
      ? client.role === "admin"
      : room === `user:${client.userId}`;
    if (matchesRoom) send(client, event, payload);
  }
}

function connect(req, res) {
  const client = {
    userId: req.user.id,
    role: req.user.role,
    response: res
  };
  clients.add(client);

  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");

  const heartbeat = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) res.write(": keep-alive\n\n");
  }, 25000);

  res.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });

  return client;
}

const realtime = {
  connect,
  send,
  to(room) {
    return {
      emit(event, payload) {
        publish(room, event, payload);
      }
    };
  },
  disconnectUser(userId) {
    for (const client of clients) {
      if (client.userId !== String(userId)) continue;
      send(client, "auth:revoked", { message: "This account has been blocked." });
      client.response.end();
    }
  }
};

export default realtime;
