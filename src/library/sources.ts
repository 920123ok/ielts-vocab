import type { SourceId } from './types';

export interface SourceInfo {
  name: string;
  home: string;
  licence: string;
  licenceUrl?: string;
  /** 來源要求附上的聲明。 */
  notice?: string;
}

export const SOURCE_INFO: Record<SourceId, SourceInfo> = {
  voa: { name: 'VOA Learning English', home: 'https://learningenglish.voanews.com/', licence: '公有領域' },
  sjk: { name: 'Science Journal for Kids', home: 'https://www.sciencejournalforkids.org/', licence: 'CC BY', licenceUrl: 'https://www.sciencejournalforkids.org/content-license.html' },
  fym: { name: 'Frontiers for Young Minds', home: 'https://kids.frontiersin.org/', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' },
  gv: { name: 'Global Voices', home: 'https://globalvoices.org/', licence: 'CC BY 3.0', licenceUrl: 'https://creativecommons.org/licenses/by/3.0/' },
  horizon: {
    name: 'Horizon Magazine',
    home: 'https://projects.research-and-innovation.ec.europa.eu/en/horizon-magazine',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    notice: 'This article was originally published in Horizon, the EU Research and Innovation magazine.',
  },
  scidev: { name: 'SciDev.Net', home: 'https://www.scidev.net/global/', licence: 'CC BY 3.0', licenceUrl: 'https://creativecommons.org/licenses/by/3.0/' },
  elife: { name: 'eLife', home: 'https://elifesciences.org/digests', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' },
};
