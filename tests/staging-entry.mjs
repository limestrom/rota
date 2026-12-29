// Test only: the real staging entry, with keys supplied by the test instead of Cloudflare.
import {staging} from '../standalone/staging.mjs';
import {accessVerifier} from '../standalone/access.mjs';
let app;
export default {fetch(request,env,ctx){
  app??=staging(accessVerifier(async()=>JSON.parse(env.TEST_KEYS)));
  return app.fetch(request,env,ctx);
}};
