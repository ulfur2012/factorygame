export interface TickBuilding {
  id: number;
  x: number;
  y: number;
  building_type: string;
  direction: number;
  recipe_id: number | null;
  progress_ticks: number;
  input_buffer: Record<string, number>;
  output_buffer: Record<string, number>;
}

export interface TickUpdate {
  type: "tick_update";
  buildings: TickBuilding[];
}

type TickCallback = (data: TickUpdate) => void;

export class GameWebSocket {
  private ws: WebSocket | null = null;
  private playerId: number;
  private callbacks: TickCallback[] = [];
  private reconnectDelay = 1000;

  constructor(playerId: number) {
    this.playerId = playerId;
    this.connect();
  }

  private connect() {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws/${this.playerId}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      console.log("WebSocket connected");
      this.reconnectDelay = 1000;
    };

    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data) as TickUpdate;
      this.callbacks.forEach((cb) => cb(data));
    };

    this.ws.onclose = () => {
      console.log("WebSocket disconnected, reconnecting...");
      setTimeout(() => this.connect(), this.reconnectDelay);
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 10000);
    };
  }

  onTick(callback: TickCallback) {
    this.callbacks.push(callback);
  }
}
