import { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import type { OnlineSubtitleSourceConfig } from '@project/common/global-state';
import { ExtensionGlobalStateProvider } from '@/services/extension-global-state-provider';
import { asbError } from '@project/common/util/log';

const globalStateProvider = new ExtensionGlobalStateProvider();

interface Props {
    // Current shortcut for loading Jimaku subtitles, if one is set
    shortcut?: string;
}

/** Jimaku API key and automatic-loading switch, shown at the top of the extension popup. */
export default function JimakuPopupSettings({ shortcut }: Props) {
    const [config, setConfig] = useState<OnlineSubtitleSourceConfig>();
    const [editingKey, setEditingKey] = useState(false);
    const [showKey, setShowKey] = useState(false);

    useEffect(() => {
        void globalStateProvider
            .get(['onlineSubtitleSourceConfig'])
            .then(({ onlineSubtitleSourceConfig }) => {
                setConfig(onlineSubtitleSourceConfig);
                // Without a key, start with the field open and keep it open while typing
                setEditingKey(onlineSubtitleSourceConfig.jimakuApiKey.trim().length === 0);
            })
            .catch((error) => asbError('popup', 'Failed to read Jimaku settings', error));
        return globalStateProvider.onUpdated((state) => {
            if (state.onlineSubtitleSourceConfig !== undefined) setConfig(state.onlineSubtitleSourceConfig);
        });
    }, []);

    const update = useCallback((changes: Partial<OnlineSubtitleSourceConfig>) => {
        setConfig((current) => (current === undefined ? current : { ...current, ...changes }));
        void globalStateProvider
            .updateWithLocking('onlineSubtitleSourceConfig', (stored) => {
                Object.assign(stored, changes);
                return true;
            })
            .catch((error) => asbError('popup', 'Failed to save Jimaku settings', error));
    }, []);

    if (config === undefined) return null;

    const hasKey = config.jimakuApiKey.trim().length > 0;
    const autoLoad = config.jimakuAutoLoad !== false;

    return (
        <Box sx={{ px: 0.5 }}>
            {!editingKey ? (
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <CheckCircleIcon color="success" fontSize="small" />
                    <Typography variant="body2" sx={{ flexGrow: 1 }}>
                        Jimaku connected
                        {shortcut ? ` · ${shortcut} loads subtitles` : ''}
                    </Typography>
                    <FormControlLabel
                        sx={{ mr: 0 }}
                        control={
                            <Switch
                                size="small"
                                checked={autoLoad}
                                onChange={(e) => update({ jimakuAutoLoad: e.target.checked })}
                            />
                        }
                        label={<Typography variant="body2">Auto-load</Typography>}
                    />
                    <Button size="small" onClick={() => setEditingKey(true)}>
                        Change key
                    </Button>
                </Stack>
            ) : (
                <Stack spacing={0.5}>
                    <TextField
                        size="small"
                        fullWidth
                        autoFocus={editingKey}
                        label="Jimaku API key"
                        type={showKey ? 'text' : 'password'}
                        value={config.jimakuApiKey}
                        onChange={(e) => update({ jimakuApiKey: e.target.value.trim() })}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && hasKey) setEditingKey(false);
                        }}
                        slotProps={{
                            input: {
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            size="small"
                                            onClick={() => setShowKey((show) => !show)}
                                            onMouseDown={(e) => e.preventDefault()}
                                        >
                                            {showKey ? (
                                                <VisibilityOffIcon fontSize="small" />
                                            ) : (
                                                <VisibilityIcon fontSize="small" />
                                            )}
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            },
                        }}
                    />
                    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="caption" color="text.secondary">
                            Needed to load Japanese subtitles automatically. Get yours from your{' '}
                            <Link href="https://jimaku.cc/account" target="_blank" rel="noopener noreferrer">
                                Jimaku account page
                            </Link>
                            .
                        </Typography>
                        <Button
                            size="small"
                            onClick={() => setEditingKey(false)}
                            disabled={!hasKey}
                            sx={{ flexShrink: 0 }}
                        >
                            Done
                        </Button>
                    </Stack>
                </Stack>
            )}
        </Box>
    );
}
