export type GoldenTask = {
  name: string;
  description?: string;
  type: "script" | "prompt";
  path: string;
  expect?: {
    exit_code?: number;
    output_contains?: string[];
    files_created?: string[];
  };
};

export type GoldenResult = {
  task: string;
  profile: string;
  timestamp: string;
  exit_code: number;
  duration_ms: number;
  stdout: string;
  stderr: string;
  passed: boolean;
};

export type ComparisonRow = {
  task: string;
  profileA: { passed: boolean; duration_ms: number } | null;
  profileB: { passed: boolean; duration_ms: number } | null;
  winner: string | null;
};
