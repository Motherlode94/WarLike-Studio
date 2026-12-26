import {noteIgnored} from './ignored-errors.js';
/**
 * WarLike Studio cloud project API transport.
 * This module deliberately DOES NOT create accounts or trust a client-provided owner ID.
 * It is inert until a verified WarLike Server backend exposes these routes.
 */
export class StudioCloudError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'StudioCloudError';
    this.status = status;
    this.code = code;
  }
}
const fail = (status, code, retryAfter) => {
  if(status===429){const seconds=Number(retryAfter),hint=Number.isFinite(seconds)&&seconds>0?' Réessaie dans '+Math.ceil(seconds/60)+' min.':'';return new StudioCloudError('Limite d’envoi atteinte.'+hint+' Réimporte la même sauvegarde pour reprendre le transfert.',429,code);}
  if(code==='ACCOUNT_CHANGED')return new StudioCloudError('Le compte WarLike a changé. Reconnecte Studio avant tout envoi.',401,code);
  if(code==='IDENTITY_REQUIRED')return new StudioCloudError('Reconnecte Studio pour vérifier ton compte.',428,code);
  if (status === 401) return new StudioCloudError('Connexion WarLike requise.', status, code);
  if (status === 403) return new StudioCloudError('Accès au projet refusé.', status, code);
  if (status === 409) return new StudioCloudError('Conflit de révision : recharge ou conserve une copie locale avant de fusionner.', status, code);
  return new StudioCloudError('Service de synchronisation indisponible (' + status + ').', status, code);
};
// A read has no side effect: when the service drops a call (overload, network), it is asked again before giving up.
export const READ_ATTEMPTS=6;
const dropped=error=>error instanceof StudioCloudError&&(error.status===0||error.status>=500);
function projectId(id) {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new TypeError('Identifiant de projet invalide.');
  return encodeURIComponent(id);
}
export class StudioCloudClient {
  #base;
  #fetch;
  #account=null;
  #identityRequest=0;
  #wait;
  constructor({ baseUrl, fetchImpl = fetch, wait = ms=>new Promise(resolve=>setTimeout(resolve,ms)) } = {}) {
    this.#wait=wait;
    if (typeof baseUrl !== 'string' || !/^https:\/\//.test(baseUrl)) throw new TypeError('Une API HTTPS authentifiée est requise.');
    const url = new URL(baseUrl);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || url.port || url.hostname.endsWith('.')) throw new TypeError('Adresse API invalide.');
    this.#base = url.origin;
    // Window.fetch must not receive the StudioCloudClient instance as its receiver.
    this.#fetch = (...args)=>fetchImpl(...args);
  }
  async #read(task,signal){
    for(let attempt=1;;attempt++){
      try{return await task();}
      catch(error){if(attempt>=READ_ATTEMPTS||!dropped(error)||signal?.aborted)throw error;}
      await this.#wait(Math.min(4000,250*2**(attempt-1)));
      if(signal?.aborted)throw signal.reason;
    }
  }
  async #request(path,options={}){
    const expectedAccount=options.expectedAccount??this.#account,once=()=>this.#send(path,{...options,expectedAccount});
    return (options.method||'GET')==='GET'?this.#read(once,options.signal):once();
  }
  async #send(path, { method = 'GET', payload, signal, unscoped=false,expectedAccount=this.#account } = {}) {
    const account=expectedAccount;
    const options = { method, mode:'cors', credentials:'include', cache:'no-store', headers:{Accept:'application/json',...(!unscoped&&account?{'X-Warlike-Studio-Account':account}:{})}, signal };
    if (payload !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(payload);
    }
    let response;
    try { response = await this.#fetch(this.#base + path, options); }
    catch (cause) {
      if (signal?.aborted) throw cause;
      throw new StudioCloudError('Réseau indisponible : sauvegarde locale conservée.', 0, 'NETWORK');
    }
    if (!response.ok) {
      let code;
      try { const errorBody = await response.json(); if (errorBody && typeof errorBody === 'object' && !Array.isArray(errorBody) && typeof errorBody.code === 'string') code = errorBody.code; } catch(ignoredError){noteIgnored(ignoredError,'studio-cloud-client · response-json')}
      if([401,403,428].includes(response.status)&&account===this.#account)this.clearIdentity();
      throw fail(response.status, code,response.headers?.get?.('Retry-After'));
    }
    if (response.status === 204) return null;
    let value;
    try { value = await response.json(); }
    catch { throw new StudioCloudError('Réponse serveur illisible.', 502, 'INVALID_RESPONSE'); }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new StudioCloudError('Réponse serveur invalide.', 502, 'INVALID_RESPONSE');
    return value;
  }
  clearIdentity(){this.#account=null;this.#identityRequest++;}
  async identity({ signal } = {}) {
    const ticket=++this.#identityRequest;
    const value = await this.#request('/api/studio/me', { signal,unscoped:true });
    if(ticket!==this.#identityRequest)throw new StudioCloudError('Vérification remplacée par une demande plus récente.',0,'SUPERSEDED');
    if (typeof value.userId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value.userId) || value.studioAccess !== true) {
      throw new StudioCloudError('Identité WarLike non vérifiée.', 403, 'NO_ACCESS');
    }
    this.#account=value.userId;
    return value;
  }
  async listProjects({ signal,expectedAccount } = {}) {
    const value = await this.#request('/api/studio/projects', { signal,expectedAccount });
    if (!Array.isArray(value.projects)) throw new StudioCloudError('Liste des projets invalide.', 502, 'INVALID_RESPONSE');
    return value.projects;
  }
  async createProject(project, { signal,expectedAccount } = {}) {
    return this.#request('/api/studio/projects', {method:'POST', payload:{project}, signal,expectedAccount});
  }
  async getProject(id, { signal,expectedAccount } = {}) {
    return this.#request('/api/studio/projects/' + projectId(id), {signal,expectedAccount});
  }
  async saveProject(id, project, revision, { signal,expectedAccount } = {}) {
    if (!Number.isSafeInteger(revision) || revision < 1) throw new TypeError('Révision attendue obligatoire.');
    return this.#request('/api/studio/projects/' + projectId(id), {method:'PUT', payload:{project,expectedRevision:revision},signal,expectedAccount});
  }
  async deleteProject(id, revision, { signal,expectedAccount } = {}) {
    if (!Number.isSafeInteger(revision) || revision < 1) throw new TypeError('Révision attendue obligatoire.');
    return this.#request('/api/studio/projects/' + projectId(id), {method:'DELETE',payload:{expectedRevision:revision},signal,expectedAccount});
  }
  async uploadAsset(project, file, { signal,expectedAccount=this.#account } = {}) {
    if (!(file instanceof Blob) || !file.size || file.size > 12 * 1024 * 1024) throw new TypeError('Fichier audio limité à 12 Mo.');
    const data = new FormData();
    data.append('file',file,typeof file.name==='string'?file.name:'studio-audio.wav');
    const account=expectedAccount;
    let response;
    try {
      response=await this.#fetch(this.#base+'/api/studio/projects/'+projectId(project)+'/assets',{
        method:'POST',mode:'cors',credentials:'include',cache:'no-store',body:data,signal,headers:{Accept:'application/json',...(account?{'X-Warlike-Studio-Account':account}:{})}
      });
    } catch (cause) {
      if(signal?.aborted)throw cause;
      throw new StudioCloudError('Envoi audio interrompu : copie locale conservée.',0,'NETWORK');
    }
    if(!response.ok){let code;try{code=(await response.json())?.code}catch(ignoredError){noteIgnored(ignoredError,'studio-cloud-client · response-json')}if([401,403,428].includes(response.status)&&account===this.#account)this.clearIdentity();throw fail(response.status,code,response.headers?.get?.('Retry-After'));}
    let asset;
    try { asset=await response.json(); }
    catch { throw new StudioCloudError('Réponse d’envoi audio invalide.',502,'INVALID_RESPONSE'); }
    if(!asset||typeof asset!=='object'||Array.isArray(asset)||typeof asset.id!=='string'||!asset.id)throw new StudioCloudError('Confirmation audio invalide.',502,'INVALID_RESPONSE');
    return asset;
  }
  async downloadAsset(project,assetId,{signal,expectedAccount=this.#account}={}){return this.#read(()=>this.#download(project,assetId,{signal,expectedAccount}),signal);}
  async #download(project,assetId,{signal,expectedAccount}){
    const account=expectedAccount;
    let response;
    try {
      response=await this.#fetch(this.#base+'/api/studio/projects/'+projectId(project)+'/assets/'+projectId(assetId),{
        method:'GET',mode:'cors',credentials:'include',cache:'no-store',signal,headers:{...(account?{'X-Warlike-Studio-Account':account}:{})}
      });
    } catch(cause) {
      if(signal?.aborted)throw cause;
      throw new StudioCloudError('Téléchargement audio interrompu.',0,'NETWORK');
    }
    if(!response.ok){let code;try{code=(await response.json())?.code}catch(ignoredError){noteIgnored(ignoredError,'studio-cloud-client · response-json')}if([401,403,428].includes(response.status)&&account===this.#account)this.clearIdentity();throw fail(response.status,code,response.headers?.get?.('Retry-After'));}
    // The connection can also drop halfway through the file.
    try{return await response.arrayBuffer();}
    catch(cause){if(signal?.aborted)throw cause;throw new StudioCloudError('Téléchargement audio interrompu.',0,'NETWORK');}
  }

}
