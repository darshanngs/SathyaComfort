export function connectEventStream({ url, token, headers = {}, onEvent, onConnectionChange }) {
  const controller = new AbortController();
  let stopped = false;
  let retryDelay = 1000;

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const readEvents = async (reader, decoder) => {
    let buffer = '';
    while (!stopped) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        let event = 'message';
        const data = [];
        for (const line of frame.split('\n')) {
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('event:')) event = line.slice(6).trim();
          if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
        }
        if (data.length) {
          try { onEvent?.(event, JSON.parse(data.join('\n'))); } catch { /* Ignore malformed event frames. */ }
        }
      }
    }
  };

  const run = async () => {
    while (!stopped) {
      try {
        const response = await fetch(url, {
          headers: { Accept: 'text/event-stream', ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          signal: controller.signal
        });
        if (!response.ok || !response.body) {
          onConnectionChange?.(false);
          if (response.status === 401 || response.status === 403) return;
          throw new Error(`Event stream returned ${response.status}`);
        }
        retryDelay = 1000;
        onConnectionChange?.(true);
        await readEvents(response.body.getReader(), new TextDecoder());
        onConnectionChange?.(false);
      } catch (error) {
        onConnectionChange?.(false);
        if (stopped || error.name === 'AbortError') return;
      }
      if (!stopped) {
        await wait(retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15000);
      }
    }
  };

  run();
  return () => {
    stopped = true;
    controller.abort();
  };
}
