// Adapter for the same controls and result schema as the Flask version.
window.OceanPages = (() => {
  let sharedZones, worker, serial = 0;
  const pending = new Map();
  async function json(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(url);
    return response.json();
  }

  function analyze(job) {
    if (!worker) {
      worker = new Worker('static/worker.js');
      worker.onmessage = ({data: {id, error, result}}) => {
        const task = pending.get(id);
        pending.delete(id);
        if (error) task.reject(new Error(error));
        else task.resolve(result);
      };
      worker.onerror = e => {
        for (const task of pending.values()) task.reject(e);
        pending.clear();
        worker.terminate();
        worker = null;
      };
    }
    return new Promise((resolve, reject) => {
      const id = ++serial;
      pending.set(id, {resolve, reject});
      worker.postMessage({...job, id}, [job.pixels.buffer]);
    });
  }

  async function profile(i) {
    sharedZones ??= json('profiles/zones.json').catch(error => {
      sharedZones = null;
      throw error;
    });
    const [details, zones] = await Promise.all([json('profiles/'+i+'.json'), sharedZones]);
    return {...details, zones};
  }

  async function predict(form) {
    const i = form.has('index') ? Number(form.get('index')) : -1;
    const region = rows[i]?.status === 'region';
    const upload = i < 0;
    const source = upload ? await createImageBitmap(form.get('image')) : img;
    const c = document.createElement('canvas');
    const w = c.width = source.width, h = c.height = source.height;
    const context = c.getContext('2d');
    context.drawImage(source, 0, 0);
    if (upload) source.close();
    const pixels = context.getImageData(0, 0, w, h).data;
    c.width = c.height = 0;
    const [result, details] = await Promise.all([
      analyze({pixels, w, h, region, upload, dual:upload || rows[i].khz.includes('+'),
        matched:form.get('matched') === '1',
        hashes:upload && w===384 && h===192
          ? rows.filter(r=>r.status==='region').map(r=>r.pixel_sha256) : []}),
      region ? profile(i) : null
    ]);
    if (details) result.analysis = details;
    return result;
  }

  function context(i) {
    return 'profiles/' + (rows[i].survey?.[0] || 'transect.png');
  }

  function markSurvey(holder, i) {
    const [,x,end,h] = rows[i].survey;
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = h;
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    const g = canvas.getContext('2d');
    g.lineJoin = 'round';
    for (const [color, width] of [['black',7],['white',3]]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.strokeRect(x+.5,2.5,end-x,h-5);
    }
    holder.append(canvas);
  }
  return {context, markSurvey, predict};
})();
