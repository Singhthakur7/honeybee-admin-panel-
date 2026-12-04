import { handleOneSignalSend } from '../_lib/serverCore';

export default async function handler(req: any, res: any) {
  await handleOneSignalSend(req, res);
}
