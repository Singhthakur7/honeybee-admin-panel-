import { handlePublicConfig } from './_lib/serverCore';

export default function handler(req: any, res: any) {
  handlePublicConfig(req, res);
}
