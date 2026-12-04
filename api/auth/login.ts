import { handleLogin } from '../_lib/serverCore';

export default function handler(req: any, res: any) {
  handleLogin(req, res);
}
