/** The in-browser ROS 2 graph. */
export class Ros {
  /** Engine: delivers queued messages. Called once per physics step with the simulated time in seconds. */
  spin(_time: number): void {}
}
