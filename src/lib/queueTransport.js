// The TV facade remains present while reconnecting. Never issue a queue
// action to a stale/disconnected transport, including a delayed menu click.
export function queueTransportAvailable(player) {
  return !!player && player.device?.connected !== false;
}

export function runQueueControl(readPlayer, action) {
  const current = readPlayer();
  if (!queueTransportAvailable(current)) return false;
  return action(current);
}
