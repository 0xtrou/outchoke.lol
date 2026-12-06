// outchoke.lol + www.outchoke.lol → outchoke.solo.engineer (301, path + query kept).
export default {
  fetch(req: Request): Response {
    const url = new URL(req.url);
    return Response.redirect(`https://outchoke.solo.engineer${url.pathname}${url.search}`, 301);
  },
};
