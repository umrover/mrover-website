interface Subteam {
  id: string;
  name: string;
  desc: string;
  docsUrl?: string;
}

export interface Branch {
  id: string;
  name: string;
  accent: string;
  subteams: Subteam[];
}

export const MISSION_STATEMENT =
  "The Michigan Mars Rover Team is a student team at the University of Michigan. Each year we design, build, and test a rover to compete in the University Rover Challenge.";

export const BRANCHES: Branch[] = [
  {
    id: "mechanical",
    name: "Mechanical",
    accent: "#FFCB05",
    subteams: [
      {
        id: "mobility",
        name: "Mobility",
        desc: "Designs the wheels, drivetrain, and suspension that carry the rover over rough terrain.",
      },
      {
        id: "chassis",
        name: "Chassis",
        desc: "Builds the rover's frame, along with the camera gimbals, electrical enclosures, and wire management.",
      },
      {
        id: "robotic-arm",
        name: "Robotic Arm",
        desc: "Builds the five degree-of-freedom arm that lifts objects, opens drawers, pushes buttons, and types.",
      },
    ],
  },
  {
    id: "science",
    name: "Science",
    accent: "#4CAF50",
    subteams: [
      {
        id: "science-payload",
        name: "Science Payload",
        desc: "Builds the system that drills for soil with an auger and tests it on the rover, along with environmental sensors and cameras for looking at rocks.",
      },
      {
        id: "astrobiology",
        name: "Astrobiology",
        desc: "Researches and develops the tests that check soil and rock samples for signs of life.",
      },
    ],
  },
  {
    id: "electrical",
    name: "Electrical",
    accent: "#CE93D8",
    subteams: [
      {
        id: "power",
        name: "Power",
        desc: "Designs the battery and the system that distributes power to the rest of the rover.",
      },
      {
        id: "embedded-hardware",
        name: "Embedded Hardware",
        desc: "Designs the circuit boards that control motors, read sensors, and connect the rover's electronics.",
        docsUrl: "https://docs.mrover.org/electrical/ehw/",
      },
      {
        id: "communications",
        name: "Communications",
        desc: "Selects and tests the radios that link the rover to the base station.",
      },
    ],
  },
  {
    id: "software",
    name: "Software",
    accent: "#90CAF9",
    subteams: [
      {
        id: "localization",
        name: "Localization",
        desc: "Combines sensor data to work out where the rover is and which way it is facing. Part of the Autonomy team.",
        docsUrl: "https://docs.mrover.org/software/autonomy/localization/overview/",
      },
      {
        id: "perception",
        name: "Perception",
        desc: "Uses cameras and other sensors to find objects and obstacles around the rover. Part of the Autonomy team.",
        docsUrl: "https://docs.mrover.org/software/autonomy/perception/overview/",
      },
      {
        id: "navigation",
        name: "Navigation",
        desc: "Plans the rover's path around obstacles using A* search. Part of the Autonomy team.",
        docsUrl: "https://docs.mrover.org/software/autonomy/navigation/overview/",
      },
      {
        id: "drone",
        name: "Drone",
        desc: "Develops a drone, flown manually or autonomously, that reads signs, finds objects, and supports communications during delivery missions.",
        docsUrl: "https://docs.mrover.org/software/drone/overview/",
      },
      {
        id: "teleoperation",
        name: "Teleoperation",
        desc: "Builds the base station interface used to drive the rover, control the arm, and watch the cameras.",
        docsUrl: "https://docs.mrover.org/software/teleop/overview/",
      },
      {
        id: "embedded-software",
        name: "Embedded Software",
        desc: "Writes the C and Python drivers that let the other software teams use the rover's hardware.",
        docsUrl: "https://docs.mrover.org/software/esw/",
      },
    ],
  },
];
