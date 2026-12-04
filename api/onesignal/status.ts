import { handleOneSignalStatus } from '../_lib/serverCore';

export default function handler(req: any, res: any) {
  handleOneSignalStatus(req, res);
}
