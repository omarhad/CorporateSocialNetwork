import {act,render,screen,waitFor} from '@testing-library/react';
import PostService from '../services/PostService';
import {setSessionToken} from '../config/session';
import {usePrivateMedia} from './privateMedia';
import {safeDemoAsset} from './mediaUrls';
let mockToken='a';
jest.mock('./AuthContext',()=>({useAuth:()=>({user:{id:mockToken},token:mockToken})}));
jest.mock('../services/PostService',()=>({__esModule:true,default:{getImage:jest.fn()}}));
jest.mock('../services/UserService',()=>({__esModule:true,default:{getAvatar:jest.fn()}}));
jest.mock('../services/StoryService',()=>({__esModule:true,default:{media:jest.fn()}}));
const fetchImage=PostService.getImage as jest.Mock;
function Media({name,enabled=true,id="same",priority=false}:{name:string;enabled?:boolean;id?:string;priority?:boolean}){
 const result=usePrivateMedia({kind:'photo',id,enabled,priority});
 return <output data-testid={name}>{result.url||result.status}</output>;
}
beforeEach(()=>{
 mockToken='a';setSessionToken(mockToken);fetchImage.mockReset();
 URL.createObjectURL=jest.fn(()=> 'blob:private');
 URL.revokeObjectURL=jest.fn();
});
afterEach(()=>setSessionToken(null));
test('shares one response across mounted subscribers and revokes on identity change',async()=>{
 fetchImage.mockResolvedValue(new Blob(['image']));
 const view=render(<><Media name="first"/><Media name="second"/></>);
 await waitFor(()=>expect(screen.getByTestId('second')).toHaveTextContent('blob:private'));
 expect(fetchImage).toHaveBeenCalledTimes(1);
 view.rerender(<Media name="first"/>);
 expect(URL.revokeObjectURL).not.toHaveBeenCalled();
 mockToken='b';fetchImage.mockResolvedValue(new Blob(['new']));act(()=>setSessionToken(mockToken));
 view.rerender(<Media name="first"/>);
 await waitFor(()=>expect(fetchImage).toHaveBeenCalledTimes(2));
 expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:private');
});
test('aborts when the last consumer leaves and discards late results',async()=>{
 let resolve!:(blob:Blob)=>void;
 fetchImage.mockImplementation(()=>new Promise(r=>resolve=r));
 const view=render(<Media name="first"/>);
 await waitFor(()=>expect(fetchImage).toHaveBeenCalledTimes(1));
 const signal=fetchImage.mock.calls[0][1] as AbortSignal;
 view.unmount();expect(signal.aborted).toBe(true);
 await act(async()=>resolve(new Blob(['late'])));
 expect(URL.createObjectURL).not.toHaveBeenCalled();
});
test('does not fetch an offscreen disabled preview or allow arbitrary local assets',()=>{
 render(<Media name="first" enabled={false}/>);
 expect(fetchImage).not.toHaveBeenCalled();
 expect(safeDemoAsset('/atelier-assets/atelier.jpg')).toBe('/atelier-assets/atelier.jpg');
 expect(safeDemoAsset('/atelier-assets/unknown.jpg')).toBeNull();
 expect(safeDemoAsset('/atelier-assets/../secret')).toBeNull();
});
test('foreground remains loadable with pinned background previews at the byte ceiling',async()=>{
 fetchImage.mockResolvedValue({size:5*1024*1024} as Blob);
 let url=0;URL.createObjectURL=jest.fn(()=> 'blob:private-'+(++url));
 const backgrounds=Array.from({length:12},(_,i)=><Media key={i} name={'background-'+i} id={'bg-'+i}/>);
 const view=render(<>{backgrounds}</>);
 await waitFor(()=>expect(fetchImage).toHaveBeenCalledTimes(11));
 view.rerender(<>{backgrounds}<Media name="viewer" id="viewer-1" priority/></>);
 await waitFor(()=>expect(screen.getByTestId('viewer')).toHaveTextContent('blob:private-'));
 view.rerender(<>{backgrounds}<Media name="viewer" id="viewer-2" priority/></>);
 await waitFor(()=>expect(fetchImage).toHaveBeenCalledWith('viewer-2',expect.any(AbortSignal)));
 await waitFor(()=>expect(screen.getByTestId('viewer')).toHaveTextContent('blob:private-'));
 expect(URL.revokeObjectURL).toHaveBeenCalled();
});