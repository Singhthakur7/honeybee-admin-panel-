import { handleEnvStatus } from './_lib/serverCore';

export default function handler(req: any, res: any) {
  handleEnvStatus(req, res);
}
