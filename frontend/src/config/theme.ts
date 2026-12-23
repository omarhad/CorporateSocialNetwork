import { createTheme } from '@mui/material/styles';

const theme = createTheme({
    palette: {
        primary: {
            main: '#c6391b',
        },
        secondary: {
            main: '#685f58',
        },
        error: {
            main: '#ff3333',
        },
        background: {
            default: '#fbf9f2', paper: '#fffef9',
        },
    },
});

export default theme;
