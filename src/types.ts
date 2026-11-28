// TypeScript view of schema.json. Only trust it for data that validateState() accepted.

export type NodeType = "note" | "card" | "group" | "link";
export type CardStatus = "todo" | "doing" | "blocked" | "done" | "active" | "paused" | "archived";

export interface GraphNode {
  id: string;
  title: string;
  type: NodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex?: number;
  config?: {
    content?: string;
    status?: CardStatus;
    tags?: string[];
    url?: string;
    from?: string;
    to?: string;
    label?: string;
  };
}

export interface Connection {
  id?: string;
  from: string;
  to: string;
  label?: string;
}

export interface GraphState {
  chrome?: { minimapVisible?: boolean; sidebarVisible?: boolean };
  nodes: GraphNode[];
  connections: Connection[];
}
