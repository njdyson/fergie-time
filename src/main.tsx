import { render } from 'preact';
import '@fontsource-variable/archivo/wdth.css';
import './ui/styles.css';
import { App } from './ui/app.tsx';

render(<App />, document.getElementById('app')!);
