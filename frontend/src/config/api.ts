import axios from 'axios';
import {demoAdapter} from './demoApi';
// This build never contacts an API server; every operation uses synthetic browser memory.
const api=axios.create({adapter:demoAdapter,headers:{'Content-Type':'application/json'}});
export default api;
