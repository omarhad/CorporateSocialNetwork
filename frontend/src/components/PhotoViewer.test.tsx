import {fireEvent,render,screen} from '@testing-library/react';
import PhotoViewer from './PhotoViewer';

jest.mock('./PostPhoto',()=>({__esModule:true,default:({id,alt}:{id:string;alt:string})=><img src={'/protected/'+id} alt={alt}/>}));

const photos=[
 {id:'one',mimeType:'image/png',alt:'Première photo'},
 {id:'two',url:'/atelier-assets/canal.jpg',alt:'Deuxième photo'}
];

test('opens at the selected photo and navigates gallery with buttons and keyboard',()=>{
 const onClose=jest.fn();
 render(<PhotoViewer items={photos} initialIndex={1} onClose={onClose}/>);
 const viewer=screen.getByRole('dialog',{name:'Visionneuse de photos'});
 expect(screen.getByText('Photo 2 sur 2')).toBeInTheDocument();
 expect(screen.getByRole('img',{name:'Deuxième photo'})).toHaveAttribute('src','/atelier-assets/canal.jpg');
 fireEvent.click(screen.getByRole('button',{name:'Photo suivante'}));
 expect(screen.getByRole('img',{name:'Première photo'})).toHaveAttribute('src','/protected/one');
 expect(screen.getByText('Photo 1 sur 2')).toBeInTheDocument();
 fireEvent.keyDown(viewer,{key:'ArrowLeft'});
 expect(screen.getByText('Photo 2 sur 2')).toBeInTheDocument();
 fireEvent.keyDown(viewer,{key:'Escape'});
 expect(onClose).toHaveBeenCalledTimes(1);
});

test('single photo hides pagination and closes with the close button or backdrop',()=>{
 const onClose=jest.fn();
 render(<PhotoViewer items={[photos[0]]} onClose={onClose}/>);
 expect(screen.queryByRole('button',{name:'Photo suivante'})).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Fermer la visionneuse'})).toHaveFocus();
 fireEvent.click(screen.getByRole('img',{name:'Première photo'}));
 expect(onClose).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Fermer la visionneuse'}));
 expect(onClose).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('dialog',{name:'Visionneuse de photos'}));
 expect(onClose).toHaveBeenCalledTimes(2);
});

test('rejects arbitrary image URLs without requesting them',()=>{
 render(<PhotoViewer items={[{id:'foreign',url:'https://example.invalid/photo.jpg'}]} onClose={()=>{}}/>);
 expect(screen.queryByRole('img')).not.toBeInTheDocument();
 expect(screen.getByRole('status')).toHaveTextContent('Photo indisponible');
});