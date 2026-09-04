window.MonacoEnvironment={getWorkerUrl:()=>new URL('../dist/monaco-worker.js',window.location.href).toString()};
import './renderer.js';
import {initializeImageManager} from './image-manager.js';

initializeImageManager();
