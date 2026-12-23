// Privacy-safe public template for GitHub Pages cloud hosting.
// ZERO personal/private details are stored here. Import your local cg-private-seed.json
// or connect a free Private GitHub Gist from the Sync / Backup button to load your real data.

window.CG_IS_PUBLIC_TEMPLATE = true;

window.CG_DEFAULT_DATA = {
  ui: {
    scene: "photo"
  },

  profile: {
    name: "Cg",
    fullName: "Student Workspace",
    degree: "BCom (Finance & Management) / BProp Conjoint",
    university: "University of Auckland",
    cohort: "Business Navigators Cohort",
    studentId: "Import private seed",
    location: "Auckland, NZ",
    currentGpa: 4.55,
    targetGpa: 5.0,
    bench1RM: 115,
    bodyweightKg: 75.0,
    heightCm: 173
  },

  // Finance starts cleanly at $0
  finance: {
    hourlyRate: 0,
    taxRatePct: 17.5,
    kiwiSaverPct: 3,
    weeklyHoursTarget: 14,
    startingBalance: 0,
    shifts: [],
    transactions: []
  },

  university: {
    gpaHistory: [
      { term: "S1 25", gpa: 4.40 },
      { term: "S2 25", gpa: 4.65 },
      { term: "SS 26", gpa: 6.00 },
      { term: "S1 26", gpa: 4.50 },
      { term: "S2 26", gpa: 4.55 }
    ],
    degreePointsCompleted: 210,
    degreePointsTotal: 540,
    weeklyStudyHours: [
      { day: "Mon", short: "M", hours: 2.0 },
      { day: "Tue", short: "T", hours: 3.5 },
      { day: "Wed", short: "W", hours: 2.5 },
      { day: "Thu", short: "T", hours: 3.0 },
      { day: "Fri", short: "F", hours: 3.5 },
      { day: "Sat", short: "S", hours: 1.5 },
      { day: "Sun", short: "S", hours: 2.0 }
    ],
    studyLogs: [
      { id: "sl1", date: "2026-12-23", course: "MATHS 102", dayIdx: 2, hours: 1.5, note: "Algebra & functions warmup" }
    ],
    courses: [
      {
        id: "maths102",
        code: "MATHS 102",
        title: "Functioning in Mathematics",
        term: "Summer School 2027",
        points: 15,
        simGrade: 7,
        schedule: "Tue-Fri 9:00 AM",
        targetGrade: "A / A-",
        modules: [
          { id: "m1", text: "Algebra & functions refresher", done: true },
          { id: "m2", text: "Graphing calculator setup", done: true },
          { id: "m3", text: "Equations, graphs & trigonometry", done: false },
          { id: "m4", text: "Past exam papers & timed drills", done: false }
        ]
      },
      {
        id: "finance383",
        code: "FINANCE 383",
        title: "Banking & Financial Institutions",
        term: "Semester 1 2027",
        points: 15,
        simGrade: 6,
        schedule: "Tue 12:00 PM | Fri 2:00 PM",
        targetGrade: "A-",
        modules: [
          { id: "f1", text: "Enrolment confirmed", done: true },
          { id: "f2", text: "Banking capital frameworks pre-read", done: false }
        ]
      },
      {
        id: "property251",
        code: "PROPERTY 251",
        title: "Property Finance & Investment",
        term: "Semester 1 2027",
        points: 15,
        simGrade: 7,
        schedule: "Wed 12:00 PM",
        targetGrade: "A",
        modules: [
          { id: "p251_1", text: "Enrolment confirmed", done: true },
          { id: "p251_2", text: "DCF & cap rate valuation spreadsheets", done: false }
        ]
      },
      {
        id: "property241",
        code: "PROPERTY 241",
        title: "Planning & Development",
        term: "Semester 1 2027",
        points: 15,
        simGrade: 6,
        schedule: "Thu 11:00 AM",
        targetGrade: "B+ / A-",
        modules: [
          { id: "p241_1", text: "Enrolment confirmed", done: true },
          { id: "p241_2", text: "Development feasibility notes", done: false }
        ]
      },
      {
        id: "maths108",
        code: "MATHS 108",
        title: "General Mathematics 1",
        term: "Semester 1 2027",
        points: 15,
        simGrade: 5,
        schedule: "Planned Sem 1 paper",
        targetGrade: "B+",
        modules: [
          { id: "m108_1", text: "Complete MATHS 102 prerequisite", done: false },
          { id: "m108_2", text: "Linear algebra & calculus problem sets", done: false }
        ]
      }
    ],
    assignments: [
      { id: "a1", course: "MATHS 102", title: "Summer School Kickoff & Setup", due: "2027-01-06", weight: "Key Date", done: false },
      { id: "a2", course: "MATHS 102", title: "Mid-Summer Test", due: "2027-01-27", weight: "20%", done: false },
      { id: "a3", course: "MATHS 102", title: "Summer School Final Exam", due: "2027-02-15", weight: "60%", done: false }
    ]
  },

  extracurriculars: {
    navigatorsTargetHours: 60,
    pillars: ["Leadership", "Entrepreneurship", "Scholarship", "Social Networks", "Employability", "Postgrad Prep"],
    activityLogs: [
      { id: "ec1", date: "2026-12-10", org: "Fashion Society", description: "Exec onboarding & annual planning", distinction: "Co-President", hours: 6, pillar: "Leadership" },
      { id: "ec2", date: "2026-12-18", org: "Consulting Group", description: "2027 marketing strategy planning", distinction: "Co-Marketing Director", hours: 3, pillar: "Employability" },
      { id: "ec3", date: "2026-12-20", org: "Personal Brand", description: "Storefront curation & product drops", distinction: "Founder", hours: 4, pillar: "Entrepreneurship" }
    ],
    roles: [
      {
        id: "role_fashion",
        org: "Student Fashion Society",
        role: "Co-President",
        badge: "Flagship",
        summary: "Exec team leadership, runway shows, market days, and apparel capsule roadmap.",
        milestones: [
          { id: "fs1", text: "Complete portfolio handovers", done: true },
          { id: "fs2", text: "Submit annual society registration MOU", done: false },
          { id: "fs3", text: "Plan Semester 1 Clubs Expo & launch", done: false }
        ]
      },
      {
        id: "role_consult",
        org: "Student Consulting Group",
        role: "Co-Marketing Director",
        badge: "Consulting",
        summary: "Brand positioning, recruitment campaigns, and client showcase events.",
        milestones: [
          { id: "cg1", text: "Attend annual planning SGM", done: true },
          { id: "cg2", text: "Draft Semester 1 recruitment calendar", done: false }
        ]
      },
      {
        id: "role_brand",
        org: "Personal Brand & Online Store",
        role: "Founder",
        badge: "Venture",
        summary: "E-commerce storefront operations, content workflows, and seasonal drops.",
        milestones: [
          { id: "pb1", text: "Refresh summer drop listings", done: true },
          { id: "pb2", text: "Build automated short-form editing workflow", done: false }
        ]
      }
    ]
  },

  calendarEvents: [
    { id: "ev1", date: "2027-01-04", time: "All Day", title: "Summer School 2027 Enrolments Close", category: "Uni", note: "Academic key date" },
    { id: "ev2", date: "2027-01-06", time: "09:00", title: "Summer School 2027 Begins (MATHS 102)", category: "Uni", note: "Kickoff lecture" },
    { id: "ev3", date: "2027-01-11", time: "17:00", title: "Clubs Annual Registration MOU Deadline", category: "Clubs", note: "Admin checkpoint" },
    { id: "ev4", date: "2027-02-15", time: "09:00", title: "Summer School Exams Window", category: "Uni", note: "MATHS 102" },
    { id: "ev5", date: "2027-02-22", time: "09:00", title: "Semester 1 Orientation Week", category: "Clubs", note: "Clubs Expo" }
  ],

  tasks: [
    { id: "t1", title: "Import private seed JSON or connect Private Gist Sync", list: "Urgent", due: "2026-12-24", priority: "High", done: false },
    { id: "t2", title: "Set hourly rate inside Finance tab before logging shifts", list: "Finance", due: "2026-12-24", priority: "Medium", done: false },
    { id: "t3", title: "Prep MATHS 102 study notes & graphing calculator", list: "UoA", due: "2027-01-04", priority: "High", done: false }
  ],

  goals: [
    {
      id: "g1",
      title: "Lift Cumulative GPA above 5.0 in 2027",
      category: "Academic",
      horizon: "Dec 2027",
      current: 4.55,
      target: 5.10,
      min: 4.0,
      unit: "GPA",
      steps: [
        { id: "gs1", text: "Pass MATHS 102 in Summer School", done: false },
        { id: "gs2", text: "Clear MATHS 108 in Semester 1", done: false },
        { id: "gs3", text: "Average B+ / A- across Stage II/III papers", done: false }
      ]
    },
    {
      id: "g2",
      title: "Land 2027/28 Consulting, Finance or Property Internship",
      category: "Career",
      horizon: "Q3 2027",
      current: 2,
      target: 10,
      min: 0,
      unit: "steps",
      steps: [
        { id: "gs4", text: "Update CV with leadership & society roles", done: true },
        { id: "gs5", text: "Practice consulting cases & valuation models", done: false }
      ]
    },
    {
      id: "g3",
      title: "Deliver Flagship 2027 Society Year",
      category: "Leadership",
      horizon: "Oct 2027",
      current: 33,
      target: 100,
      min: 0,
      unit: "%",
      steps: [
        { id: "gs6", text: "Onboard executive team", done: true },
        { id: "gs7", text: "Complete annual registration MOU", done: false },
        { id: "gs8", text: "Launch Semester 1 events & capsule", done: false }
      ]
    }
  ],

  health: {
    today: {
      waterLiters: 2.0,
      waterGoal: 3.5,
      creatineTaken: false,
      creatineWeekCount: 3,
      sleepHours: 7.4,
      weightKg: 75.0,
      eatenIds: ["rice_chicken", "oats_banana"]
    },
    measurements: [
      { label: "Height", value: "173 cm" },
      { label: "Weight", value: "75.0 kg" },
      { label: "1RM Bench", value: "115 kg" },
      { label: "Chest", value: "103 cm" }
    ],
    stapleFoods: [
      { id: "rice_chicken", name: "White Rice + Chicken (200g)", kcal: 610, protein: 52 },
      { id: "rice_mince", name: "White Rice + Lean Mince (200g)", kcal: 670, protein: 46 },
      { id: "rice_fish", name: "White Rice + Fish (200g)", kcal: 560, protein: 44 },
      { id: "oats_banana", name: "Oatmeal + Banana + Nuts", kcal: 480, protein: 14 },
      { id: "toast_yogurt", name: "Whole-Grain Toast + Yogurt", kcal: 340, protein: 13 }
    ],
    lifts: [
      { id: "l1", name: "Bench Press (1RM 115 kg)", group: "Push", weight: 80, setsReps: "3 x 10", history: [72.5, 75, 77.5, 80, 80] },
      { id: "l2", name: "Incline Bench Press", group: "Push", weight: 30, setsReps: "3 x 10", history: [25, 27.5, 27.5, 30, 30] },
      { id: "l3", name: "DB Lateral Raises", group: "Push", weight: 14, setsReps: "3 x 10", history: [10, 12, 12, 14, 14] },
      { id: "l4", name: "V-Bar Tricep Pushdowns", group: "Arms", weight: 41, setsReps: "3 x 10", history: [35, 38, 38, 41, 41] },
      { id: "l5", name: "Hammer Curls", group: "Arms", weight: 22, setsReps: "3 x 10", history: [18, 20, 20, 22, 22] },
      { id: "l6", name: "Seated Rows", group: "Pull", weight: 30, setsReps: "3 x 10", history: [25, 27.5, 30, 30, 30] }
    ],
    workoutLogs: [
      { id: "wl1", date: "2026-12-23", name: "Social Volleyball + Heavy Bag", mins: 60, intensity: 82 },
      { id: "wl2", date: "2026-12-22", name: "Pull & Forearms", mins: 65, intensity: 74 },
      { id: "wl3", date: "2026-12-21", name: "Push Hypertrophy", mins: 70, intensity: 86 }
    ],
    sleepNights: [
      { day: "Mon", short: "M", hrs: 7.2 },
      { day: "Tue", short: "T", hrs: 6.8 },
      { day: "Wed", short: "W", hrs: 7.9 },
      { day: "Thu", short: "T", hrs: 7.1 },
      { day: "Fri", short: "F", hrs: 6.4 },
      { day: "Sat", short: "S", hrs: 8.2 },
      { day: "Sun", short: "S", hrs: 7.4 }
    ],
    weightHistory: [
      { label: "Nov 14", kg: 74.6 },
      { label: "Nov 27", kg: 75.0 },
      { label: "Dec 10", kg: 75.1 },
      { label: "Dec 24", kg: 75.0 }
    ]
  }
};
