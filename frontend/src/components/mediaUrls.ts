const demoAssets=new Set(['/atelier-assets/atelier.jpg','/atelier-assets/canal.jpg']);
export function safeDemoAsset(value?:string|null):string|null {
 return value&&demoAssets.has(value)?"/CorporateSocialNetwork"+value:null;
}