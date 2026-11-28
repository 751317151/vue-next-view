import { publicTags } from '../../utils/public-taxonomy';

export default defineEventHandler(async (event) => publicTags(event));
