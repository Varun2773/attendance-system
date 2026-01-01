// Source - https://stackoverflow.com/a
// Posted by Solz, modified by community. See post 'Timeline' for change history
// Retrieved 2026-01-01, License - CC BY-SA 4.0

declare namespace Express {
  export interface Request {
    userId: string;
    role: "student" | "teacher";
  }
}
