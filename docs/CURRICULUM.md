# Curriculum

180 concepts, 9 levels, in the order a robot is built. Each line is one playable challenge.
Format: `id`: **Name**: what the player must come away understanding. The line with `>` under a level is what the menu says there: what the level gives the robot, why now, and what it leads to. At most 230 characters.

IDs are stable: they key save data, deep links and tests. Pack codes (L1, L3A, ...) match `docs/PLAN.md`.

## Level 1: Physics, why anything moves at all (pack L1, 15)
> A robot is a machine that pushes, turns and carries, so it can only do what forces allow. In this level you make those forces visible. Every motor, leg and gripper later on has to deal with them.

- `torque`: **Torque**: twisting force, force times distance; what a motor gives
- `lever`: **Lever**: a longer arm trades force for distance
- `friction`: **Friction**: lets wheels grip and grippers hold; wastes energy
- `center-of-mass`: **Centre of mass**: keep it over the feet or the robot falls
- `gravity-compensation`: **Gravity compensation**: torque a joint needs to hold still against gravity
- `moment-of-inertia`: **Moment of inertia**: how hard something is to spin up; long arms are slow
- `momentum`: **Momentum**: mass times speed; a fast arm keeps moving after the motor stops
- `angular-momentum`: **Angular momentum**: falling cat, flipping robot turning in air
- `centripetal-force`: **Centripetal force**: inward pull that keeps a fast-turning robot from sliding out
- `f-equals-ma`: **F = ma**: force equals mass times acceleration
- `spring-force`: **Spring force**: further stretch, harder pull-back
- `damping`: **Damping**: force that eats motion so things settle instead of bouncing forever
- `resonance`: **Resonance**: small pushes at the natural frequency build into big shakes
- `energy`: **Energy**: battery joules become motion and heat; decides how long the robot runs
- `impulse`: **Impulse**: force times time; a soft landing over longer time breaks nothing

## Level 2: Math, how a robot knows where its hand is (pack L2, 16)
> To pick up a cup, a robot has to work out where its hand is and where the cup is, from joint angles and noisy sensors. This level is about those sums. You need them again for control, navigation and arms.

- `rotation-matrices`: **Rotation matrices**: 3x3 grid that turns a point around an axis
- `quaternions`: **Quaternions**: 4 numbers for rotation that never get stuck the way angles do
- `homogeneous-transforms`: **Homogeneous transforms**: rotation plus shift in one 4x4 matrix, chained joint by joint
- `forward-kinematics`: **Forward kinematics**: joint angles in, hand position out
- `inverse-kinematics`: **Inverse kinematics**: hand position in, joint angles out; often two answers, sometimes none
- `jacobian`: **Jacobian**: how a small change in each joint moves the hand; used for speed and force
- `gaussian`: **Gaussian distribution**: bell curve that describes most sensor noise
- `bayes-rule`: **Bayes rule**: update what you believe when new evidence arrives
- `kalman-filter`: **Kalman filter**: blends a prediction with a noisy measurement into a better guess
- `particle-filter`: **Particle filter**: thousands of guesses, weighted by how well they match the sensors
- `least-squares`: **Least squares**: line that best fits noisy points; calibration lives on it
- `gradient-descent`: **Gradient descent**: walk downhill on an error until it is as small as it gets
- `constrained-optimization`: **Constrained optimization**: best answer that still obeys the limits
- `ode-integration`: **ODE integration**: step a motion forward in small time slices; every simulator does this
- `fourier-transform`: **Fourier transform**: splits a signal into frequencies so you can find the vibration
- `pca`: **PCA**: finds the few directions that matter most in a big pile of data

## Level 3: The body, mechanisms and motors
> Now the robot gets joints that move. Most motors turn too fast and too weakly for a knee or a gripper, so gears, screws and rods change their motion. Here you try both halves, and level 4 gives them power.

### 3A Mechanisms (pack L3A, 15)

- `spur-gears`: **Spur gears**: two toothed wheels, trade speed for torque
- `rack-and-pinion`: **Rack and pinion**: gear on a toothed bar, spinning into a straight line
- `worm-gear`: **Worm gear**: screw drives a wheel; huge reduction, often can't be back-driven
- `bevel-gears`: **Bevel gears**: turn motion 90 degrees around a corner
- `belt-and-pulley`: **Belt and pulley**: moves rotation across a gap, quietly; 3D printers run on them
- `four-bar-linkage`: **Four-bar linkage**: four rods and four pins that trace a curve; knees, wipers, grippers
- `slider-crank`: **Slider-crank**: spinning into back-and-forth, like an engine piston
- `scotch-yoke`: **Scotch yoke**: pin in a slot, smooth back-and-forth from a wheel
- `cam-and-follower`: **Cam and follower**: shaped wheel that pushes a rod in any pattern you cut
- `lead-screw`: **Lead screw**: nut on a threaded rod, precise straight motion
- `geneva-drive`: **Geneva drive**: continuous spinning in, step-by-step motion out
- `ratchet-and-pawl`: **Ratchet and pawl**: turns one way, locks the other
- `block-and-tackle`: **Block and tackle**: more rope, less force; pulleys share the load
- `toggle-linkage`: **Toggle linkage**: nearly straight links give huge force at the end of the stroke; clamps use it
- `pantograph`: **Pantograph**: linkage that copies a motion at bigger or smaller scale

### 3B Motors and actuators (pack L3B, 15)

- `brushed-dc-motor`: **Brushed DC motor**: cheapest spinning motor, in every toy and kit
- `brushless-motor`: **Brushless motor**: no brushes to wear out, more power for its size; drones and humanoids
- `stepper-motor`: **Stepper motor**: moves in exact steps without a sensor; 3D printers and CNC
- `servo`: **Servo**: motor, gearbox and position sensor in one box; you send an angle
- `induction-motor`: **Induction motor**: tough AC motor in factories and some cars
- `linear-motor`: **Linear motor**: motor unrolled flat, pushes in a straight line with no gears
- `solenoid`: **Solenoid**: coil that pulls a rod in; on or off, like a door lock
- `voice-coil`: **Voice coil**: speaker motor, tiny precise strokes
- `hydraulic-cylinder`: **Hydraulic cylinder**: oil under pressure, enormous force; excavators and old Atlas
- `pneumatic-cylinder`: **Pneumatic cylinder**: air under pressure, fast and cheap, but hard to stop mid-way
- `air-muscle`: **Air muscle**: braided tube that shortens when inflated, like a real muscle
- `shape-memory-wire`: **Shape memory wire**: wire that shrinks when heated
- `piezo-stack`: **Piezo stack**: crystals that grow a few microns when voltage is applied; ultra precise
- `dielectric-elastomer`: **Dielectric elastomer**: soft film that stretches when charged
- `twisted-string`: **Twisted string**: twist two strings and they shorten with a lot of force

## Level 4: The nerves, electronics that power and wire it (pack L4, 15)
> A chip can decide what a motor should do, but it cannot feed one: a motor needs far more current. This level brings power safely from the battery to every part, and signals to and from the chip that runs it all.

- `battery-bms`: **Battery + BMS**: energy plus a board that stops overcharging or catching fire
- `fuse`: **Fuse**: cheap part that dies so expensive ones don't
- `buck-converter`: **Buck converter**: steps high voltage down without wasting much as heat
- `ldo-regulator`: **LDO regulator**: simple, quiet step-down for small loads like chips
- `decoupling-capacitor`: **Decoupling capacitor**: tiny local energy tank next to each chip, kills power glitches
- `mosfet`: **MOSFET**: electronic switch; how a 3.3 V pin controls an amp-hungry motor
- `h-bridge`: **H-bridge**: four switches that let a motor spin both ways
- `flyback-diode`: **Flyback diode**: catches the voltage spike when a motor or coil switches off
- `shunt-resistor`: **Shunt resistor**: tiny resistor that lets you measure current, so you know the motor's load
- `microcontroller`: **Microcontroller**: small computer running the real-time loop
- `crystal-oscillator`: **Crystal oscillator**: clock that keeps the chip's timing exact
- `adc`: **ADC**: turns a sensor voltage into a number the chip can read
- `op-amp`: **Op-amp**: amplifies tiny sensor signals before the ADC reads them
- `pull-up-resistor`: **Pull-up resistor**: keeps a pin at a known level when nothing is pressing it
- `can-transceiver`: **CAN transceiver**: lets dozens of motor drivers talk on two wires; cars and humanoids use it

## Level 5: The senses, how it sees and feels (pack L5, 15)
> A robot without sensors walks into the table. Every sensor here notices one kind of thing and misses others, so real robots carry several. In level 6, the controllers act on what the sensors report.

- `rgb-camera`: **RGB camera**: colour pictures, cheap and rich, but no distance
- `depth-camera`: **Depth camera**: distance for every pixel, from infrared patterns or two lenses
- `lidar`: **LiDAR**: spinning lasers that measure distance all around; self-driving cars and mapping
- `event-camera`: **Event camera**: reports only what changes, thousands of times a second
- `thermal-camera`: **Thermal camera**: sees heat, works in the dark
- `imu`: **IMU**: accelerometer plus gyroscope, feels tilt and turning; drifts over time
- `joint-encoder`: **Joint encoder**: measures each joint's angle exactly
- `force-torque-sensor`: **Force/torque sensor**: feels push and twist at the wrist
- `tactile-skin`: **Tactile skin**: feels touch and pressure across a surface, like fingertips
- `motor-current-sensing`: **Motor current sensing**: more current means more load, so the motor itself becomes a sensor
- `ultrasonic-sensor`: **Ultrasonic sensor**: a sound ping and its echo give a distance; cheap and rough
- `radar`: **Radar**: radio waves that see through rain, dust and fog
- `gnss-rtk`: **GNSS / RTK**: satellite position, down to centimetres with RTK corrections
- `wheel-odometry`: **Wheel odometry**: counts wheel turns to estimate distance; slips on smooth floors
- `microphone-array`: **Microphone array**: several mics that hear where a sound comes from

## Level 6: The reflexes, the control loop that keeps it steady (pack L6, 14)
> Loads change and joints rub, so a motor alone never does quite what you ask. A control loop measures the error and corrects it many times a second. Without one, no robot in the next levels could balance or grip.

- `bang-bang`: **Bang-bang**: fully on or fully off; simple but always wobbles around the target
- `p-control`: **P control**: push in proportion to the error; fast but under load stops short
- `pid`: **PID**: adds memory of past error and a brake on speed; lands exactly on target
- `gravity-comp-control`: **Gravity compensation**: add exactly the torque gravity takes, and the arm floats
- `cascaded-loops`: **Cascaded loops**: position sets speed, speed sets current; each inner loop runs faster
- `motion-profile`: **Motion profile**: ramp speed up and down smoothly so nothing shakes or spills
- `feedforward`: **Feedforward**: send the command a model predicts before any error shows up
- `input-shaping`: **Input shaping**: split a move into timed steps that cancel the swing
- `pure-pursuit-control`: **Pure pursuit**: steer toward a point a little ahead on the path
- `lqr`: **LQR**: computes the best feedback gains from a model; balances poles and two-wheel robots
- `mpc`: **MPC**: simulates many futures, takes one step of the best, then plans again
- `impedance-control`: **Impedance control**: arm acts like a spring you can set, so it's safe to push
- `force-control`: **Force control**: controls how hard it presses, not where it is
- `visual-servoing`: **Visual servoing**: uses the camera image as the error and moves until the part is centered

## Level 7: Getting around, wheels, legs and path planning
> With senses and reflexes, the robot can leave its stand. First you try ways to move, on wheels, tracks, legs and rotors. Then the robot learns to find its way on a map without hitting anything.

### 7A Locomotion (pack L7A, 15)

- `differential-drive`: **Differential drive**: two wheels at different speeds to turn; robot vacuums
- `ackermann-steering`: **Ackermann steering**: front wheels steer, like a car
- `mecanum-wheels`: **Mecanum wheels**: angled rollers let it slide sideways
- `swerve-drive`: **Swerve drive**: every wheel steers on its own; any direction, any time
- `tracks`: **Tracks**: tank treads that spread the weight over soft or rough ground
- `rocker-bogie`: **Rocker-bogie**: Mars rover suspension that climbs rocks with all wheels touching
- `two-wheel-balancing`: **Two-wheel balancing**: balances like a Segway, constantly correcting
- `bipedal-walking`: **Bipedal walking**: two legs, always catching a controlled fall
- `quadruped-trot`: **Quadruped trot**: diagonal legs move together, stable and fast
- `hexapod-tripod`: **Hexapod tripod gait**: three legs always on the ground, very stable
- `hopping`: **Hopping**: stores energy in a spring and bounces
- `wheeled-legs`: **Wheeled legs**: legs with wheels at the end; drive when flat, step when not
- `quadrotor`: **Quadrotor**: four propellers, tilts to move
- `snake-crawling`: **Snake crawling**: waves its body to push off the ground
- `fish-swimming`: **Fish swimming**: flexes its tail to push water

### 7B Navigation, with ROS 2 / Nav2 concepts and topics (pack L7B, 15)

- `dijkstra`: **Dijkstra**: finds the shortest path by spreading out evenly from the start
- `a-star`: **A\***: Dijkstra with a hint toward the goal, much faster
- `d-star-lite`: **D\* Lite**: re-plans quickly when the map changes
- `rrt`: **RRT**: grows a random tree through space until it reaches the goal
- `rrt-star`: **RRT\***: RRT that keeps rewiring the tree to make the path shorter
- `prm`: **PRM**: scatters random points, connects them into a road map, then searches it
- `potential-fields`: **Potential fields**: goal pulls, obstacles push
- `pure-pursuit-nav`: **Pure pursuit**: chases a point just ahead on the path
- `stanley-controller`: **Stanley controller**: steers to fix both heading and distance from the path
- `dynamic-window`: **Dynamic window approach**: tries many speeds a moment ahead and picks a safe, fast one
- `occupancy-grid`: **Occupancy grid**: map of small squares marked free, full or unknown
- `icp-scan-matching`: **ICP scan matching**: lines up two lidar scans to see how far the robot moved
- `amcl`: **AMCL**: particle filter localization; where am I on a known map
- `loop-closure`: **Loop closure**: recognizes a place it's seen before and fixes the drift
- `frontier-exploration`: **Frontier exploration**: drives to the edge of what it knows to map new space

## Level 8: The hands, arms and grippers (extra weight on FK and IK play)
> A robot that only drives can look at things but not move them. Arms bring a tool to the right place, and grippers hold on. No gripper suits everything, from thin glass to ripe fruit, so you compare many.

### 8A Arms (pack L8A, 15)

- `six-axis-arm`: **6-axis arm**: six joints put the tool at any spot and any angle; the standard factory arm
- `seven-axis-arm`: **7-axis arm**: one extra joint lets the elbow move while the hand stays still
- `scara`: **SCARA**: swings flat and moves up and down; fast part placing on boards
- `cartesian-gantry`: **Cartesian gantry**: three straight rails, x, y and z; simple and very accurate
- `cylindrical-arm`: **Cylindrical arm**: turns on a post, slides up and down, reaches out
- `polar-arm`: **Polar arm**: turns, tilts and slides a boom; Unimate, the first factory robot, was one
- `palletizing-arm`: **Palletizing arm**: extra rods keep the tool level, 4 motors stack heavy boxes
- `delta-robot`: **Delta robot**: three light arms share one platform, over 100 picks a minute
- `stewart-platform`: **Stewart platform**: six legs tilt and shift a platform; flight simulators
- `five-bar-arm`: **Five-bar arm**: two base motors drive a closed loop, light and stiff
- `cable-robot`: **Cable robot**: winches hold a load in the air, like the stadium camera
- `surgical-arm`: **Surgical arm**: tool always pivots around the small cut in the patient
- `continuum-arm`: **Continuum arm**: bends along its whole length like an elephant trunk
- `dual-arm-robot`: **Dual-arm robot**: one hand holds, the other works
- `mobile-manipulator`: **Mobile manipulator**: an arm on wheels, works anywhere in a warehouse or home

### 8B Grippers (pack L8B, 15)

- `parallel-jaw`: **Parallel jaw gripper**: two flat fingers close straight toward each other; the default
- `angular-gripper`: **Angular gripper**: fingers swing closed on pivots, like pliers
- `three-jaw`: **Three-jaw gripper**: centres round parts automatically
- `adaptive-fingers`: **Adaptive fingers**: jointed fingers that wrap odd shapes with one motor
- `fin-ray`: **Fin ray fingers**: fish-fin-inspired fingers that bend toward what they touch
- `suction-cup`: **Suction cup**: vacuum holds flat, smooth things; most warehouse picking
- `vacuum-foam`: **Vacuum foam gripper**: foam pad with many holes, grabs boxes of mixed sizes
- `magnetic-gripper`: **Magnetic gripper**: grabs steel instantly, drops it when switched off
- `electroadhesion`: **Electroadhesion**: static electricity holds fabric and paper
- `gecko-adhesive`: **Gecko adhesive**: micro-hairs that stick like a gecko's foot, no glue
- `soft-pneumatic`: **Soft pneumatic fingers**: rubber fingers that curl when inflated; fruit and fish
- `jamming-gripper`: **Jamming gripper**: bag of grains goes soft, molds around the object, then locks hard
- `needle-gripper`: **Needle gripper**: small needles hook into fabric and foam
- `bernoulli-gripper`: **Bernoulli gripper**: airflow lifts thin wafers without touching them
- `dexterous-hand`: **Dexterous hand**: five fingers and many motors, the hardest one to control

## Level 9: The full body, what's inside a humanoid (pack L9, 15)
> A humanoid has to carry its own motors, gears and battery on two legs, so every part must be light, strong and safe to bump. You see which parts engineers choose and why. Then your robot is complete and goes for a walk.

Uses full humanoid models, with balance and locomotion play.

- `humanoid-bldc`: **BLDC motor**: brushless motor in almost every joint
- `harmonic-drive`: **Harmonic drive**: flexing gear with zero backlash and huge reduction in a flat package
- `planetary-gearbox`: **Planetary gearbox**: gears orbiting a centre gear, compact and strong
- `cycloidal-drive`: **Cycloidal drive**: wobbling disk that survives shocks, popular in legs
- `roller-screw`: **Roller screw**: turns spinning into a strong straight push, for knees and ankles
- `motor-driver`: **Motor driver**: board that turns commands into precise motor current
- `battery-pack`: **Battery pack**: a few hours of work on one charge, the heaviest single part
- `onboard-computer`: **Onboard computer**: runs perception and the brain, often with a GPU
- `ethercat-bus`: **EtherCAT bus**: one fast network that ties every joint together
- `absolute-encoder`: **Absolute encoder**: knows each joint's angle the moment it powers on
- `humanoid-imu`: **IMU**: feels which way is down, the core of balance
- `foot-force-sensors`: **Foot force sensors**: feel how the weight is spread on each foot
- `quasi-direct-drive`: **Quasi-direct drive**: strong motor with a small gearbox, so the joint feels impacts
- `series-elastic-actuator`: **Series elastic actuator**: spring in the joint that absorbs shocks and measures force
- `tendon-driven-hand`: **Tendon-driven hand**: motors in the forearm pull cables, like your own tendons

## Extra: ROS 2, how the programs of a robot work together (pack ROS2)
> Many robot teams use ROS 2 to connect their programs. These lessons go from the idea to the tools you will meet, with real commands. The rover at the end runs on a small copy of ROS 2 in your browser. That is not a real install, so there is nothing to set up.

- `ros2-overview`: **What ROS 2 is**: libraries and tools that connect the many programs of one robot
- `ros2-topics`: **Nodes and topics**: small programs that share data under a name, such as /scan
- `ros2-qos`: **Messages and QoS**: what a message contains, and what happens when one gets lost
- `ros2-actions`: **Services and actions**: ask a question with one answer, or start a long job that you can cancel
- `ros2-tf2`: **tf2 frames**: turns "1 m ahead of the laser" into a place on the map
- `ros2-launch`: **Launch, parameters, bags**: start a whole robot, adjust it, and record what it did
- `ros2-control`: **ros2_control**: swap the motors of an arm without rewriting the code that moves it
- `ros2-nav2-moveit`: **Nav2 and MoveIt 2**: ready-made packages that drive a robot and move an arm
- `ros`: **Rover on topics**: send goals to a rover that only listens to messages
