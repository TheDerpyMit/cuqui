import type { Box } from './model';
type Node = Box & { id: string };
interface Grid {
  engine: { nodes: Node[] };
  on(type: string, callback: () => void): void;
  destroy(remove: boolean): void;
}
export declare const GridStack: { init(options: object, el: HTMLElement): Grid };
