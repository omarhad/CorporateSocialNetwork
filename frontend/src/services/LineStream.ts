import { Post } from '../config/types';

export async function connectLines(signal: AbortSignal, receive: (posts: Post[]) => void, connection: (online: boolean) => void, unauthorized: () => void) {
    const sleep = () => new Promise<void>(resolve => {
        if (signal.aborted) {resolve();return;}
        const timeout = window.setTimeout(resolve, 2000);
        signal.addEventListener('abort', () => {clearTimeout(timeout);resolve();}, {once:true});
    });
    while (!signal.aborted) {
        try {
            const response = await fetch((process.env.REACT_APP_API_URL || '') + '/post/events', {
                headers: {Authorization:'Bearer '+localStorage.getItem('token')}, signal,
            });
            if (response.status === 401) { unauthorized(); return; }
            if (!response.ok || !response.body) throw new Error('Connexion au flux impossible');
            connection(true);
            const reader=response.body.getReader(),decoder=new TextDecoder();
            let pending='';
            try {
                while (!signal.aborted) {
                    const {value,done}=await reader.read();
                    if(done)break;
                    pending+=decoder.decode(value,{stream:true});
                    pending=pending.replace(/\r\n/g,'\n');
                    let boundary=pending.indexOf('\n\n');
                    while(boundary>=0){
                        const block=pending.slice(0,boundary);
                        pending=pending.slice(boundary+2);
                        const data=block.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
                        if(data){const result=JSON.parse(data);if(Array.isArray(result))receive(result);}
                        boundary=pending.indexOf('\n\n');
                    }
                }
            } finally {reader.releaseLock();}
        } catch { /* Reconnexion et snapshot complet, sauf arrêt volontaire. */ }
        if(!signal.aborted){connection(false);await sleep();}
    }
}
