const ARCHIVE = 'https://archive.org';

interface ArchiveEdition {
  id: string;
  file: string;
  title: string;
  year: number;
  duration: number;
  credit: string;
  rights: 'cc0' | 'mark' | 'dedication';
}

const editions: ArchiveEdition[] = [
  {
    id: 'TheGeneral', file: 'The_General_512kb.mp4', title: 'The General',
    year: 1927, duration: 4039, credit: 'Buster Keaton · Clyde Bruckman', rights: 'dedication',
  },
  {
    id: 'Nosferatu1922', file: 'Nosferatu-smaller2.mp4', title: 'Nosferatu',
    year: 1922, duration: 5514, credit: 'F. W. Murnau', rights: 'cc0',
  },
  {
    id: 'the-great-train-robbery-1903', file: 'The Great Train Robbery (1903).mp4', title: 'The Great Train Robbery',
    year: 1903, duration: 692, credit: 'Edwin S. Porter', rights: 'mark',
  },
  {
    id: 'gov.archives.arc.45017', file: 'gov.archives.arc.45017_512kb.mp4', title: 'The Eagle Has Landed: The Flight of Apollo 11',
    year: 1969, duration: 1706, credit: 'NASA · U.S. National Archives', rights: 'cc0',
  },
  {
    id: 'ATripDownMarketStreet_HD', file: 'ATripDownMarketStreet_HD.mp4', title: 'A Trip Down Market Street Before the Fire',
    year: 1906, duration: 751, credit: 'Miles Brothers · Prelinger Archives', rights: 'cc0',
  },
  {
    id: 'SanFranc1906', file: 'SanFranc1906.mp4', title: 'San Francisco Earthquake Aftermath, Part 1',
    year: 1906, duration: 1406, credit: 'Prelinger Archives', rights: 'dedication',
  },
  {
    id: 'ToNewHor1940', file: 'ToNewHor1940.mp4', title: 'To New Horizons',
    year: 1940, duration: 1381, credit: 'Jam Handy Organization · Prelinger Archives', rights: 'dedication',
  },
  {
    id: 'DuckandC1951', file: 'DuckandC1951.ia.mp4', title: 'Duck and Cover',
    year: 1951, duration: 555, credit: 'Archer Productions · Prelinger Archives', rights: 'dedication',
  },
  {
    id: 'Designfo1956', file: 'Designfo1956.mp4', title: 'Design for Dreaming',
    year: 1956, duration: 557, credit: 'MPO Productions · Prelinger Archives', rights: 'dedication',
  },
  {
    id: 'MasterHa1936', file: 'MasterHa1936.mp4', title: 'Master Hands, Part I',
    year: 1936, duration: 296, credit: 'Jam Handy Organization · Prelinger Archives', rights: 'dedication',
  },
];

const rightsUrls = {
  cc0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  mark: 'https://creativecommons.org/publicdomain/mark/1.0/',
  dedication: 'https://creativecommons.org/licenses/publicdomain/',
};

export const ARCHIVE_FILMS = editions.map(({ id, file, rights, ...film }) => ({
  ...film,
  url: `${ARCHIVE}/download/${id}/${encodeURIComponent(file)}`,
  poster: `${ARCHIVE}/services/img/${id}`,
  page: `${ARCHIVE}/details/${id}`,
  licenseUrl: rightsUrls[rights],
  isCc0: rights === 'cc0',
}));
