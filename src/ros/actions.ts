import type { RosNode } from './graph.ts';
import { actionShape, copyMessage } from './messages.ts';
import type { ActionType, FeedbackOf, GoalOf, Partly, ResultOf } from './messages.ts';

export type Ending = 'succeeded' | 'canceled' | 'aborted' | 'rejected';
export type GoalStatus = 'sent' | 'executing' | 'canceling' | Ending;

export interface ServerHandlers<T extends ActionType> {
  /** Return false to reject the goal. A goal you accept replaces the running one, which ends as aborted. */
  onGoal?(goal: GoalOf<T>): boolean | void;
  /**
   * By default a cancelled goal ends at once. With this handler it stays active, with status `canceling`,
   * until you call `goal.canceled()`. Use it to slow down first.
   */
  onCancel?(goal: ServerGoal<T>): void;
}

/** Runs goals one at a time. Do the work in your `step` hook while `active` is not null. */
export class ActionServer<T extends ActionType = any> {
  active: ServerGoal<T> | null = null;
  /** The newest goal, still there after it ended. */
  last: ServerGoal<T> | null = null;
  readonly name: string;
  readonly type: T;
  readonly node: RosNode;
  private readonly handlers: ServerHandlers<T>;

  constructor(node: RosNode, name: string, type: T, handlers: ServerHandlers<T>) {
    this.node = node;
    this.name = name;
    this.type = type;
    this.handlers = handlers;
  }

  /** Engine: a goal arrived. */
  offer(client: ClientGoal<T>): void {
    if (this.handlers.onGoal?.(client.goal) === false) return client.end('rejected', client.result);
    this.active?.abort();
    this.active = this.last = new ServerGoal(this, client);
    client.follow('executing');
  }

  /** Engine: somebody asked to cancel the running goal. */
  requestCancel(goal = this.active): void {
    if (!goal || goal !== this.active || goal.status !== 'executing') return;
    if (!this.handlers.onCancel) return goal.canceled();
    goal.status = 'canceling';
    goal.client.follow('canceling');
    this.handlers.onCancel(goal);
  }

  destroy(): void {
    this.active = null;
    this.node.ros.actions.delete(this.name);
    this.node.release(this);
  }
}

/** A running goal, as the server sees it. End it with `succeed`, `abort` or `canceled`. */
export class ServerGoal<T extends ActionType = any> {
  status: GoalStatus = 'executing';
  readonly goal: GoalOf<T>;
  /** Fill it in, then call `publishFeedback()`. */
  readonly feedback: FeedbackOf<T>;
  /** Fill it in before you end the goal. */
  readonly result: ResultOf<T>;
  readonly client: ClientGoal<T>;
  private readonly server: ActionServer<T>;

  constructor(server: ActionServer<T>, client: ClientGoal<T>) {
    const shape = actionShape(server.type);
    this.server = server;
    this.client = client;
    this.goal = client.goal;
    this.feedback = shape.feedback();
    this.result = shape.result();
  }

  publishFeedback(): void {
    if (this.server.active === this) this.client.receive(this.feedback);
  }
  succeed(): void { this.end('succeeded'); }
  abort(): void { this.end('aborted'); }
  canceled(): void { this.end('canceled'); }

  private end(status: Ending): void {
    if (this.server.active !== this) return;
    this.server.active = null;
    this.status = status;
    this.client.end(status, this.result);
  }
}

export interface ClientHandlers<T extends ActionType> {
  onFeedback?(feedback: FeedbackOf<T>): void;
  /** Called exactly once, however the goal ends. */
  onEnd?(status: Ending, result: ResultOf<T>): void;
}

export class ActionClient<T extends ActionType = any> {
  readonly name: string;
  readonly type: T;
  private readonly node: RosNode;

  constructor(node: RosNode, name: string, type: T) {
    this.node = node;
    this.name = name;
    this.type = type;
  }

  /** Is there a server for this action? */
  get ready(): boolean { return this.node.ros.actions.has(this.name); }

  /** Sends a goal; fields you leave out keep their ROS default. Answers arrive during later steps. */
  send(goal: Partly<GoalOf<T>>, handlers: ClientHandlers<T> = {}): ClientGoal<T> {
    const server = this.node.ros.actions.get(this.name) as ActionServer<T> | undefined;
    if (!server) throw new Error(`No server for action "${this.name}". Check client.ready first`);
    if (server.type !== this.type) throw new Error(`Action "${this.name}" is ${server.type}, not ${this.type}`);
    return new ClientGoal(this.node, server, goal, handlers);
  }
}

/** A goal, as the client that sent it sees it. */
export class ClientGoal<T extends ActionType = any> {
  status: GoalStatus = 'sent';
  readonly goal: GoalOf<T>;
  /** The newest feedback that arrived. */
  readonly feedback: FeedbackOf<T>;
  readonly result: ResultOf<T>;
  private readonly inbox: FeedbackOf<T>;
  private waiting = false;
  private readonly node: RosNode;
  private readonly server: ActionServer<T>;
  private readonly handlers: ClientHandlers<T>;

  constructor(node: RosNode, server: ActionServer<T>, goal: Partly<GoalOf<T>>, handlers: ClientHandlers<T>) {
    const shape = actionShape(server.type);
    this.node = node;
    this.server = server;
    this.handlers = handlers;
    this.goal = shape.goal();
    this.feedback = shape.feedback();
    this.inbox = shape.feedback();
    this.result = shape.result();
    copyMessage(this.goal, goal);
    this.node.ros.post({ deliver: () => { if (server.node.alive) server.offer(this); } });
  }

  get done(): boolean {
    return this.status !== 'sent' && this.status !== 'executing' && this.status !== 'canceling';
  }

  cancel(): void {
    this.node.ros.post({
      deliver: () => { if (this.server.active?.client === this) this.server.requestCancel(); },
    });
  }

  /** Engine: feedback on its way. Only the newest is kept, like depth 1. */
  receive(feedback: FeedbackOf<T>): void {
    copyMessage(this.inbox, feedback);
    if (this.waiting) return;
    this.waiting = true;
    this.node.ros.post(this);
  }

  /** Engine: feedback arrives. */
  deliver(): void {
    this.waiting = false;
    if (!this.node.alive) return;
    copyMessage(this.feedback, this.inbox);
    this.handlers.onFeedback?.(this.feedback);
  }

  /** Engine */
  follow(status: GoalStatus): void {
    this.node.ros.post({ deliver: () => { if (!this.done) this.status = status; } });
  }

  /** Engine */
  end(status: Ending, result: ResultOf<T>): void {
    copyMessage(this.result, result);
    this.node.ros.post({
      deliver: () => {
        this.status = status;
        if (this.node.alive) this.handlers.onEnd?.(status, this.result);
      },
    });
  }
}
