export const ELECTRONICS_ALLIED_TOPICS = [
  "Electronic Components & Materials",
  "Electronic Devices & Analog Circuits",
  "Digital Electronics",
  "Power Electronics & Linear ICs",
  "Microprocessors & Microcontrollers",
  "Communication Systems",
  "Electrical Circuits & Network Theory",
  "Electronic Measurements & Instrumentation",
  "Control Systems",
  "Computer Networks & Embedded Basics",
  "PCB, Soldering & Workshop Practice",
];

export const RRB_EXAMS = [
  {
    id: "rrb-je",
    name: "RRB JE",
    subtitle: "Junior Engineer",
    stages: [
      {
        id: "cbt-1",
        name: "CBT 1",
        label: "Screening",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "mathematics", name: "Mathematics", questions: 30 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 25 },
          { id: "general-awareness", name: "General Awareness", questions: 15 },
          { id: "general-science", name: "General Science", questions: 30 },
        ],
      },
      {
        id: "cbt-2",
        name: "CBT 2",
        label: "Merit",
        details: "150 Qs · 120 Mins",
        subjects: [
          { id: "general-awareness", name: "General Awareness", questions: 15 },
          { id: "physics-and-chemistry", name: "Physics & Chemistry", questions: 15 },
          {
            id: "computer-awareness",
            bankId: "computer-awareness",
            name: "Basics of Computers & Applications",
            questions: 10,
          },
          {
            id: "environment",
            name: "Basics of Environment & Pollution Control",
            questions: 10,
          },
          {
            id: "electronics",
            bankId: "electronics",
            name: "Technical Abilities – Electronics & Allied",
            questions: 100,
            electronics: true,
          },
        ],
      },
    ],
  },
  {
    id: "rrb-ntpc-graduate",
    name: "RRB NTPC",
    subtitle: "Graduate",
    stages: [
      {
        id: "cbt-1",
        name: "CBT 1",
        label: "Screening",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "general-awareness", name: "General Awareness", questions: 40 },
          { id: "mathematics", name: "Mathematics", questions: 30 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 30 },
        ],
      },
      {
        id: "cbt-2",
        name: "CBT 2",
        label: "Merit",
        details: "120 Qs · 90 Mins",
        subjects: [
          { id: "general-awareness", name: "General Awareness", questions: 50 },
          { id: "mathematics", name: "Mathematics", questions: 35 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 35 },
        ],
      },
    ],
  },
  {
    id: "rrb-ntpc-undergraduate",
    name: "RRB NTPC",
    subtitle: "Undergraduate",
    stages: [
      {
        id: "cbt-1",
        name: "CBT 1",
        label: "Screening",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "general-awareness", name: "General Awareness", questions: 40 },
          { id: "mathematics", name: "Mathematics", questions: 30 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 30 },
        ],
      },
      {
        id: "cbt-2",
        name: "CBT 2",
        label: "Merit",
        details: "120 Qs · 90 Mins",
        subjects: [
          { id: "general-awareness", name: "General Awareness", questions: 50 },
          { id: "mathematics", name: "Mathematics", questions: 35 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 35 },
        ],
      },
    ],
  },
  {
    id: "rrb-alp",
    name: "RRB ALP",
    subtitle: "Assistant Loco Pilot",
    stages: [
      {
        id: "cbt-1",
        name: "CBT 1",
        label: "Screening",
        details: "75 Qs · 60 Mins",
        subjects: [
          { id: "mathematics", name: "Mathematics" },
          { id: "reasoning", name: "Mental Ability (Reasoning)" },
          { id: "general-science", name: "General Science" },
        ],
      },
      {
        id: "cbt-2-part-a",
        bankId: "cbt-2-part-a",
        name: "CBT 2 – Part A",
        label: "Merit",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "mathematics", name: "Mathematics" },
          { id: "reasoning", name: "General Intelligence & Reasoning" },
          {
            id: "basic-science-and-engineering",
            name: "Basic Science & Engineering (incl. Engineering Drawing & IT Literacy)",
          },
        ],
      },
      {
        id: "cbt-2-part-b",
        bankId: "cbt-2-part-b",
        name: "CBT 2 – Part B",
        label: "Qualifying",
        details: "75 Qs · 60 Mins",
        subjects: [
          {
            id: "electronics-trade",
            name: "Relevant ITI / DGT Trade (Electronics Mechanic)",
            electronics: true,
          },
        ],
      },
      {
        id: "cbat",
        name: "CBAT",
        label: "Psycho Test",
        details: "Aptitude test batteries",
        negativeMarking: false,
        subjects: [
          {
            id: "aptitude-test-batteries",
            name: "Aptitude Test Batteries",
            note: "No negative marking",
          },
        ],
      },
    ],
  },
  {
    id: "rrb-technician",
    name: "RRB Technician",
    subtitle: "Grade I Signal & Grade III",
    stages: [
      {
        id: "grade-i-signal",
        bankId: "single-stage-cbt",
        name: "Grade I Signal · Single-Stage CBT",
        label: "Merit",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "general-awareness", name: "General Awareness", questions: 10 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 15 },
          {
            id: "computer-awareness",
            name: "Basics of Computers & Applications",
            questions: 20,
          },
          { id: "mathematics", name: "Mathematics", questions: 20 },
          {
            id: "basic-science-and-engineering",
            bankId: "electronics",
            name: "Basic Science & Engineering",
            questions: 35,
            electronics: true,
          },
        ],
      },
      {
        id: "grade-iii",
        bankId: "single-stage-cbt",
        name: "Grade III · Single-Stage CBT",
        label: "Merit",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "mathematics", name: "Mathematics", questions: 25 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 25 },
          { id: "general-science", name: "General Science", questions: 40 },
          { id: "general-awareness", name: "General Awareness", questions: 10 },
        ],
      },
    ],
  },
  {
    id: "rrb-group-d",
    name: "RRB Group D",
    subtitle: "Level-1",
    stages: [
      {
        id: "cbt",
        name: "CBT",
        label: "Merit",
        details: "100 Qs · 90 Mins",
        subjects: [
          { id: "general-science", name: "General Science", questions: 25 },
          { id: "mathematics", name: "Mathematics", questions: 25 },
          { id: "reasoning", name: "General Intelligence & Reasoning", questions: 30 },
          {
            id: "general-awareness",
            name: "General Awareness & Current Affairs",
            questions: 20,
          },
        ],
      },
      {
        id: "pet",
        name: "PET",
        label: "Qualifying Only",
        details: "Physical Efficiency Test",
        negativeMarking: false,
        subjects: [
          {
            id: "pet-standards",
            name: "Weight-carrying (35 kg male / 20 kg female) & 1000m Run",
            note: "Qualifying only",
          },
        ],
      },
    ],
  },
  {
    id: "rrb-section-controller",
    name: "RRB Section Controller",
    subtitle: "CBT + CBAT",
    stages: [
      {
        id: "cbt",
        name: "CBT",
        label: "70% Weightage",
        details: "100 Qs · 120 Mins",
        subjects: [
          { id: "analytical-and-math", name: "Analytical & Mathematical Capability", questions: 60 },
          { id: "logical-capability", name: "Logical Capability", questions: 20 },
          { id: "mental-reasoning", name: "Mental Reasoning", questions: 20 },
        ],
      },
      {
        id: "cbat",
        name: "CBAT",
        label: "30% Weightage",
        details: "Minimum T-score 42 in each test",
        negativeMarking: false,
        subjects: [
          { id: "cbat-memory", name: "Memory Test" },
          { id: "cbat-directions", name: "Following Directions Test" },
          { id: "cbat-concentration", name: "Concentration & Attention Test" },
          { id: "cbat-depth", name: "Perception of Depth Test" },
          { id: "cbat-spatial", name: "Spatial Scanning Test" },
        ],
      },
    ],
  },
];

export const EXAM_FILTERS = [
  { id: "all", label: "All Exams" },
  { id: "rrb-je", label: "RRB JE" },
  { id: "rrb-ntpc-graduate", label: "RRB NTPC (Graduate)" },
  { id: "rrb-ntpc-undergraduate", label: "RRB NTPC (Undergraduate)" },
  { id: "rrb-alp", label: "RRB ALP" },
  { id: "rrb-technician", label: "Technician" },
  { id: "rrb-group-d", label: "Group D" },
  { id: "rrb-section-controller", label: "Section Controller" },
];
