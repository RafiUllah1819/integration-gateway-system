// Augment Express Request with authenticated partner context.
// Set by the `authenticate` middleware on every protected route.
declare namespace Express {
  interface Request {
    partner: {
      id: string;
      name: string;
      webhookUrl: string | null;
    };
  }
}
