import { AppBar, Toolbar, Typography, Button } from '@mui/material';
import { Link } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function NavBar() {
    const { token, logout } = useAuth();
    return <AppBar position="static" sx={{ background: "#221e1a", boxShadow: "none" }}>
        <Toolbar>
            <Typography variant="h6" component={Link} to="/" sx={{ flexGrow: 1, color: 'inherit', textDecoration: 'none' }}>
                Groupomania
            </Typography>
            {token && <Button onClick={logout} color="inherit">Déconnexion</Button>}
        </Toolbar>
    </AppBar>;
}
