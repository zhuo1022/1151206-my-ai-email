export type Weather = {
  location: string;
  date: string;
  description: string;
  tempMax: number;
  tempMin: number;
  rainChance: number;
  current: {
    time: string;
    temperature: number;
    feelsLike: number;
    humidity: number;
    description: string;
  };
  source: string;
};

export type Stock = {
  stockNo: string;
  name: string;
  tradeDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  change: number;
  changePercent: number | null;
  volumeShares: number;
  note: string;
  source: string;
};

export type NewsItem = {
  title: string;
  source: string;
  link: string;
  publishedAt: string | null;
};

export type Ai = {
  weatherSummary: string;
  stockSummary: string;
  newsSummary: string;
  encouragement: string;
};

export type Brief = {
  date: string;
  generatedAt: string;
  weather: Weather | null;
  stock: Stock | null;
  news: NewsItem[] | null;
  ai: Ai | null;
  errors?: Record<string, string>;
};
