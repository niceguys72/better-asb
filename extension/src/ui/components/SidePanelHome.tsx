import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { ChromeExtension } from '@project/common/app';
import { useTranslation } from 'react-i18next';
import CenteredGridItem from '@project/extension/src/ui/components/CenteredGridItem';
import CenteredGridContainer from '@project/extension/src/ui/components/CenteredGridContainer';
import LoadSubtitlesIcon from '@project/common/components/LoadSubtitlesIcon';
import HistoryIcon from '@mui/icons-material/History';
import ButtonGroup from '@mui/material/ButtonGroup';
import TutorialIcon from '@project/common/components/TutorialIcon';
import SubtitlesIcon from '@mui/icons-material/Subtitles';

interface Props {
    extension: ChromeExtension;
    videoElementCount: number;
    miningHistoryCount: number;
    onLoadSubtitles: () => void;
    onLoadJimakuSubtitles: () => void;
    onShowMiningHistory: () => void;
    onOpenUserGuide: () => void;
}

const VideoElementInfoText = ({ videoElementCount }: { videoElementCount: number }) => {
    const { t } = useTranslation();
    return (
        <Box p={3}>
            <Typography align="center" variant="h6">
                {videoElementCount === 0 ? t('landing.noVideoElementsDetected') : t('landing.videoElementsDetected')}
            </Typography>
        </Box>
    );
};

const SidePanelHome = ({
    videoElementCount,
    miningHistoryCount,
    onLoadSubtitles,
    onLoadJimakuSubtitles,
    onShowMiningHistory,
    onOpenUserGuide,
}: Props) => {
    const { t } = useTranslation();

    return (
        <CenteredGridContainer direction="column">
            <CenteredGridItem>
                <VideoElementInfoText videoElementCount={videoElementCount} />
            </CenteredGridItem>
            <CenteredGridItem>
                <ButtonGroup variant="contained" color="primary" orientation="vertical">
                    <Button
                        startIcon={<LoadSubtitlesIcon />}
                        disabled={videoElementCount === 0}
                        onClick={onLoadSubtitles}
                    >
                        {t('action.loadSubtitles')}
                    </Button>
                    <Button
                        startIcon={<SubtitlesIcon />}
                        disabled={videoElementCount === 0}
                        onClick={onLoadJimakuSubtitles}
                    >
                        Load from Jimaku
                    </Button>
                    <Button startIcon={<HistoryIcon />} onClick={onShowMiningHistory}>
                        {`${t('bar.miningHistory')} (${miningHistoryCount})`}
                    </Button>
                    <Button startIcon={<TutorialIcon />} onClick={onOpenUserGuide}>
                        {t('action.userGuide')}
                    </Button>
                    <Button
                        onClick={() => void browser.tabs.create({ url: browser.runtime.getURL('/mining-setup.html') })}
                    >
                        Dictionary & Anki setup
                    </Button>
                </ButtonGroup>
            </CenteredGridItem>
        </CenteredGridContainer>
    );
};

export default SidePanelHome;
