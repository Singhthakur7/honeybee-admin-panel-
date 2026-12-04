import { handleLogout } from '../_lib/serverCore';

export default function handler(req: any, res: any) {
  handleLogout(req, res);
}
