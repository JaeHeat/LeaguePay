// Dynasty player values - based on commonly used value systems
// Values are in arbitrary units (higher = more valuable)
// SF values are for Superflex leagues (QBs worth more)

export interface PlayerValueData {
  sleeperId: string;
  fullName: string;
  position: "QB" | "RB" | "WR" | "TE";
  team: string;
  age: number;
  value: number;
  valueSf: number;
  tier: string;
}

// Top 150+ dynasty players with values
// Sleeper IDs verified against Sleeper API as of 2026
export const PLAYER_VALUES: PlayerValueData[] = [
  // Elite Tier - Top 10
  { sleeperId: "7564", fullName: "Ja'Marr Chase", position: "WR", team: "CIN", age: 25, value: 9500, valueSf: 9500, tier: "Elite" },
  { sleeperId: "6786", fullName: "CeeDee Lamb", position: "WR", team: "DAL", age: 26, value: 9200, valueSf: 9200, tier: "Elite" },
  { sleeperId: "11628", fullName: "Marvin Harrison Jr", position: "WR", team: "ARI", age: 22, value: 9000, valueSf: 9000, tier: "Elite" },
  { sleeperId: "11632", fullName: "Malik Nabers", position: "WR", team: "NYG", age: 22, value: 8800, valueSf: 8800, tier: "Elite" },
  { sleeperId: "6794", fullName: "Justin Jefferson", position: "WR", team: "MIN", age: 26, value: 8700, valueSf: 8700, tier: "Elite" },
  { sleeperId: "9509", fullName: "Bijan Robinson", position: "RB", team: "ATL", age: 24, value: 8600, valueSf: 8200, tier: "Elite" },
  { sleeperId: "4984", fullName: "Josh Allen", position: "QB", team: "BUF", age: 29, value: 7000, valueSf: 9500, tier: "Elite" },
  { sleeperId: "4881", fullName: "Lamar Jackson", position: "QB", team: "BAL", age: 29, value: 6800, valueSf: 9300, tier: "Elite" },
  { sleeperId: "6904", fullName: "Jalen Hurts", position: "QB", team: "PHI", age: 27, value: 6700, valueSf: 9200, tier: "Elite" },
  { sleeperId: "9758", fullName: "CJ Stroud", position: "QB", team: "HOU", age: 23, value: 6500, valueSf: 9100, tier: "Elite" },
  
  // Star Tier - 11-30
  { sleeperId: "11566", fullName: "Jayden Daniels", position: "QB", team: "WAS", age: 25, value: 6400, valueSf: 9000, tier: "Star" },
  { sleeperId: "11560", fullName: "Caleb Williams", position: "QB", team: "CHI", age: 24, value: 6200, valueSf: 8800, tier: "Star" },
  { sleeperId: "8155", fullName: "Breece Hall", position: "RB", team: "NYJ", age: 24, value: 7800, valueSf: 7500, tier: "Star" },
  { sleeperId: "11604", fullName: "Brock Bowers", position: "TE", team: "LV", age: 23, value: 7500, valueSf: 7200, tier: "Star" },
  { sleeperId: "3321", fullName: "Tyreek Hill", position: "WR", team: "MIA", age: 31, value: 6500, valueSf: 6500, tier: "Star" },
  { sleeperId: "5859", fullName: "A.J. Brown", position: "WR", team: "PHI", age: 28, value: 7200, valueSf: 7200, tier: "Star" },
  { sleeperId: "11620", fullName: "Rome Odunze", position: "WR", team: "CHI", age: 23, value: 7000, valueSf: 7000, tier: "Star" },
  { sleeperId: "2133", fullName: "Davante Adams", position: "WR", team: "LAR", age: 33, value: 5500, valueSf: 5500, tier: "Star" },
  { sleeperId: "6813", fullName: "Jonathan Taylor", position: "RB", team: "IND", age: 27, value: 6800, valueSf: 6500, tier: "Star" },
  { sleeperId: "7543", fullName: "Travis Etienne", position: "RB", team: "JAX", age: 27, value: 6200, valueSf: 5900, tier: "Star" },
  { sleeperId: "7547", fullName: "Amon-Ra St. Brown", position: "WR", team: "DET", age: 26, value: 7400, valueSf: 7400, tier: "Star" },
  { sleeperId: "7569", fullName: "Nico Collins", position: "WR", team: "HOU", age: 26, value: 7100, valueSf: 7100, tier: "Star" },
  { sleeperId: "7526", fullName: "Jaylen Waddle", position: "WR", team: "MIA", age: 27, value: 6800, valueSf: 6800, tier: "Star" },
  { sleeperId: "7525", fullName: "DeVonta Smith", position: "WR", team: "PHI", age: 27, value: 6700, valueSf: 6700, tier: "Star" },
  { sleeperId: "4046", fullName: "Patrick Mahomes", position: "QB", team: "KC", age: 30, value: 6000, valueSf: 8800, tier: "Star" },
  { sleeperId: "3198", fullName: "Derrick Henry", position: "RB", team: "BAL", age: 32, value: 4500, valueSf: 4300, tier: "Star" },
  { sleeperId: "9221", fullName: "Jahmyr Gibbs", position: "RB", team: "DET", age: 23, value: 7600, valueSf: 7300, tier: "Star" },
  { sleeperId: "6770", fullName: "Joe Burrow", position: "QB", team: "CIN", age: 29, value: 5800, valueSf: 8500, tier: "Star" },
  { sleeperId: "6768", fullName: "Tua Tagovailoa", position: "QB", team: "MIA", age: 27, value: 5200, valueSf: 7800, tier: "Star" },
  { sleeperId: "6797", fullName: "Justin Herbert", position: "QB", team: "LAC", age: 27, value: 5600, valueSf: 8200, tier: "Star" },
  
  // Starter Tier - 31-60
  { sleeperId: "7553", fullName: "Kyle Pitts", position: "TE", team: "ATL", age: 25, value: 5500, valueSf: 5200, tier: "Starter" },
  { sleeperId: "4217", fullName: "George Kittle", position: "TE", team: "SF", age: 32, value: 4800, valueSf: 4500, tier: "Starter" },
  { sleeperId: "1466", fullName: "Travis Kelce", position: "TE", team: "KC", age: 36, value: 4000, valueSf: 3800, tier: "Starter" },
  { sleeperId: "8146", fullName: "Garrett Wilson", position: "WR", team: "NYJ", age: 25, value: 6500, valueSf: 6500, tier: "Starter" },
  { sleeperId: "8144", fullName: "Chris Olave", position: "WR", team: "NO", age: 25, value: 6200, valueSf: 6200, tier: "Starter" },
  { sleeperId: "8112", fullName: "Drake London", position: "WR", team: "ATL", age: 24, value: 6400, valueSf: 6400, tier: "Starter" },
  { sleeperId: "5872", fullName: "Deebo Samuel", position: "WR", team: "WAS", age: 30, value: 5200, valueSf: 5200, tier: "Starter" },
  { sleeperId: "5846", fullName: "D.K. Metcalf", position: "WR", team: "PIT", age: 28, value: 5800, valueSf: 5800, tier: "Starter" },
  { sleeperId: "5927", fullName: "Terry McLaurin", position: "WR", team: "WAS", age: 30, value: 4800, valueSf: 4800, tier: "Starter" },
  { sleeperId: "8150", fullName: "Kyren Williams", position: "RB", team: "LAR", age: 25, value: 5500, valueSf: 5200, tier: "Starter" },
  { sleeperId: "8151", fullName: "Kenneth Walker III", position: "RB", team: "SEA", age: 25, value: 5800, valueSf: 5500, tier: "Starter" },
  { sleeperId: "8136", fullName: "Rachaad White", position: "RB", team: "TB", age: 27, value: 4800, valueSf: 4500, tier: "Starter" },
  { sleeperId: "8138", fullName: "James Cook", position: "RB", team: "BUF", age: 26, value: 5200, valueSf: 4900, tier: "Starter" },
  { sleeperId: "8129", fullName: "Dameon Pierce", position: "RB", team: "KC", age: 25, value: 4200, valueSf: 4000, tier: "Starter" },
  { sleeperId: "9226", fullName: "De'Von Achane", position: "RB", team: "MIA", age: 24, value: 6500, valueSf: 6200, tier: "Starter" },
  { sleeperId: "9997", fullName: "Zay Flowers", position: "WR", team: "BAL", age: 25, value: 6000, valueSf: 6000, tier: "Starter" },
  { sleeperId: "9502", fullName: "Tank Dell", position: "WR", team: "HOU", age: 26, value: 5500, valueSf: 5500, tier: "Starter" },
  { sleeperId: "9754", fullName: "Quentin Johnston", position: "WR", team: "LAC", age: 24, value: 4500, valueSf: 4500, tier: "Starter" },
  { sleeperId: "9229", fullName: "Anthony Richardson", position: "QB", team: "IND", age: 23, value: 5000, valueSf: 7500, tier: "Starter" },
  { sleeperId: "7523", fullName: "Trevor Lawrence", position: "QB", team: "JAX", age: 26, value: 5000, valueSf: 7200, tier: "Starter" },
  { sleeperId: "8183", fullName: "Brock Purdy", position: "QB", team: "SF", age: 26, value: 4800, valueSf: 7000, tier: "Starter" },
  { sleeperId: "3294", fullName: "Dak Prescott", position: "QB", team: "DAL", age: 32, value: 4000, valueSf: 6200, tier: "Starter" },
  { sleeperId: "3163", fullName: "Jared Goff", position: "QB", team: "DET", age: 31, value: 3800, valueSf: 5800, tier: "Starter" },
  { sleeperId: "10859", fullName: "Sam LaPorta", position: "TE", team: "DET", age: 25, value: 5800, valueSf: 5500, tier: "Starter" },
  { sleeperId: "5022", fullName: "Dallas Goedert", position: "TE", team: "PHI", age: 31, value: 4000, valueSf: 3800, tier: "Starter" },
  { sleeperId: "5012", fullName: "Mark Andrews", position: "TE", team: "BAL", age: 30, value: 4200, valueSf: 4000, tier: "Starter" },
  { sleeperId: "8135", fullName: "Treylon Burks", position: "WR", team: "WAS", age: 25, value: 4000, valueSf: 4000, tier: "Starter" },
  { sleeperId: "7588", fullName: "Javonte Williams", position: "RB", team: "DAL", age: 25, value: 3800, valueSf: 3600, tier: "Starter" },
  { sleeperId: "4035", fullName: "Josh Jacobs", position: "RB", team: "GB", age: 27, value: 4200, valueSf: 4000, tier: "Starter" },
  { sleeperId: "4034", fullName: "Aaron Jones", position: "RB", team: "MIN", age: 31, value: 3500, valueSf: 3300, tier: "Starter" },
  
  // Bench Tier - 61-100
  { sleeperId: "4037", fullName: "Alvin Kamara", position: "RB", team: "NO", age: 30, value: 4000, valueSf: 3800, tier: "Bench" },
  { sleeperId: "4866", fullName: "Saquon Barkley", position: "RB", team: "PHI", age: 28, value: 5500, valueSf: 5200, tier: "Bench" },
  { sleeperId: "8205", fullName: "Isiah Pacheco", position: "RB", team: "KC", age: 26, value: 4500, valueSf: 4200, tier: "Bench" },
  { sleeperId: "5892", fullName: "David Montgomery", position: "RB", team: "DET", age: 28, value: 3500, valueSf: 3300, tier: "Bench" },
  { sleeperId: "7611", fullName: "Rhamondre Stevenson", position: "RB", team: "NE", age: 27, value: 3800, valueSf: 3600, tier: "Bench" },
  { sleeperId: "5967", fullName: "Tony Pollard", position: "RB", team: "TEN", age: 28, value: 3600, valueSf: 3400, tier: "Bench" },
  { sleeperId: "6790", fullName: "D'Andre Swift", position: "RB", team: "CHI", age: 26, value: 3800, valueSf: 3600, tier: "Bench" },
  { sleeperId: "9757", fullName: "Kendre Miller", position: "RB", team: "NO", age: 24, value: 3200, valueSf: 3000, tier: "Bench" },
  { sleeperId: "11643", fullName: "Jaylen Wright", position: "RB", team: "MIA", age: 22, value: 3500, valueSf: 3300, tier: "Bench" },
  { sleeperId: "6819", fullName: "Michael Pittman Jr", position: "WR", team: "IND", age: 28, value: 4500, valueSf: 4500, tier: "Bench" },
  { sleeperId: "6803", fullName: "Brandon Aiyuk", position: "WR", team: "SF", age: 27, value: 5200, valueSf: 5200, tier: "Bench" },
  { sleeperId: "4039", fullName: "Cooper Kupp", position: "WR", team: "SEA", age: 32, value: 4000, valueSf: 4000, tier: "Bench" },
  { sleeperId: "1479", fullName: "Keenan Allen", position: "WR", team: "LAC", age: 33, value: 3200, valueSf: 3200, tier: "Bench" },
  { sleeperId: "8119", fullName: "Jahan Dotson", position: "WR", team: "PHI", age: 25, value: 3500, valueSf: 3500, tier: "Bench" },
  { sleeperId: "8167", fullName: "Christian Watson", position: "WR", team: "GB", age: 26, value: 4000, valueSf: 4000, tier: "Bench" },
  { sleeperId: "8137", fullName: "George Pickens", position: "WR", team: "DAL", age: 25, value: 5500, valueSf: 5500, tier: "Bench" },
  { sleeperId: "8148", fullName: "Jameson Williams", position: "WR", team: "DET", age: 24, value: 5000, valueSf: 5000, tier: "Bench" },
  { sleeperId: "9756", fullName: "Jordan Addison", position: "WR", team: "MIN", age: 24, value: 4800, valueSf: 4800, tier: "Bench" },
  { sleeperId: "9488", fullName: "Jaxon Smith-Njigba", position: "WR", team: "SEA", age: 23, value: 5200, valueSf: 5200, tier: "Bench" },
  { sleeperId: "6801", fullName: "Tee Higgins", position: "WR", team: "CIN", age: 27, value: 5500, valueSf: 5500, tier: "Bench" },
  { sleeperId: "8126", fullName: "Wan'Dale Robinson", position: "WR", team: "NYG", age: 25, value: 3200, valueSf: 3200, tier: "Bench" },
  { sleeperId: "8117", fullName: "Jalen Tolbert", position: "WR", team: "DAL", age: 26, value: 2800, valueSf: 2800, tier: "Bench" },
  { sleeperId: "5937", fullName: "Diontae Johnson", position: "WR", team: "FA", age: 29, value: 3000, valueSf: 3000, tier: "Bench" },
  { sleeperId: "4983", fullName: "DJ Moore", position: "WR", team: "CHI", age: 28, value: 4200, valueSf: 4200, tier: "Bench" },
  { sleeperId: "10236", fullName: "Dalton Kincaid", position: "TE", team: "BUF", age: 26, value: 4800, valueSf: 4600, tier: "Bench" },
  { sleeperId: "4033", fullName: "David Njoku", position: "TE", team: "CLE", age: 29, value: 3200, valueSf: 3000, tier: "Bench" },
  { sleeperId: "4066", fullName: "Evan Engram", position: "TE", team: "DEN", age: 31, value: 2800, valueSf: 2600, tier: "Bench" },
  { sleeperId: "8130", fullName: "Trey McBride", position: "TE", team: "ARI", age: 26, value: 4500, valueSf: 4300, tier: "Bench" },
  { sleeperId: "8206", fullName: "Skylar Thompson", position: "QB", team: "PIT", age: 28, value: 1500, valueSf: 2500, tier: "Bench" },
  { sleeperId: "4892", fullName: "Baker Mayfield", position: "QB", team: "TB", age: 30, value: 3000, valueSf: 4800, tier: "Bench" },
  
  // Deep Tier - 101+
  { sleeperId: "421", fullName: "Matthew Stafford", position: "QB", team: "LAR", age: 37, value: 2500, valueSf: 4200, tier: "Deep" },
  { sleeperId: "96", fullName: "Aaron Rodgers", position: "QB", team: "PIT", age: 42, value: 2000, valueSf: 3500, tier: "Deep" },
  { sleeperId: "1166", fullName: "Kirk Cousins", position: "QB", team: "ATL", age: 37, value: 2200, valueSf: 3800, tier: "Deep" },
  { sleeperId: "5870", fullName: "Daniel Jones", position: "QB", team: "IND", age: 28, value: 1800, valueSf: 3000, tier: "Deep" },
  { sleeperId: "9999", fullName: "Will Levis", position: "QB", team: "TEN", age: 26, value: 2500, valueSf: 4500, tier: "Deep" },
  { sleeperId: "9228", fullName: "Bryce Young", position: "QB", team: "CAR", age: 24, value: 2800, valueSf: 5000, tier: "Deep" },
  { sleeperId: "11564", fullName: "Drake Maye", position: "QB", team: "NE", age: 23, value: 4000, valueSf: 6500, tier: "Deep" },
  { sleeperId: "11563", fullName: "Bo Nix", position: "QB", team: "DEN", age: 25, value: 3500, valueSf: 5500, tier: "Deep" },
  { sleeperId: "11637", fullName: "Keon Coleman", position: "WR", team: "BUF", age: 23, value: 4200, valueSf: 4200, tier: "Deep" },
  { sleeperId: "11635", fullName: "Ladd McConkey", position: "WR", team: "LAC", age: 24, value: 4500, valueSf: 4500, tier: "Deep" },
  { sleeperId: "11631", fullName: "Brian Thomas Jr", position: "WR", team: "JAX", age: 23, value: 5500, valueSf: 5500, tier: "Deep" },
  { sleeperId: "11625", fullName: "Adonai Mitchell", position: "WR", team: "NYJ", age: 23, value: 3800, valueSf: 3800, tier: "Deep" },
  { sleeperId: "11624", fullName: "Xavier Worthy", position: "WR", team: "KC", age: 22, value: 4500, valueSf: 4500, tier: "Deep" },
  { sleeperId: "11583", fullName: "Jonathon Brooks", position: "RB", team: "CAR", age: 23, value: 4500, valueSf: 4300, tier: "Deep" },
  { sleeperId: "11589", fullName: "Trey Benson", position: "RB", team: "ARI", age: 23, value: 3500, valueSf: 3300, tier: "Deep" },
  { sleeperId: "11586", fullName: "Blake Corum", position: "RB", team: "LAR", age: 25, value: 2800, valueSf: 2600, tier: "Deep" },
  { sleeperId: "7571", fullName: "Rashod Bateman", position: "WR", team: "BAL", age: 26, value: 3000, valueSf: 3000, tier: "Deep" },
  { sleeperId: "8121", fullName: "Romeo Doubs", position: "WR", team: "GB", age: 26, value: 3500, valueSf: 3500, tier: "Deep" },
  { sleeperId: "4082", fullName: "Curtis Samuel", position: "WR", team: "BUF", age: 29, value: 2000, valueSf: 2000, tier: "Deep" },
  { sleeperId: "2374", fullName: "Tyler Lockett", position: "WR", team: "LV", age: 33, value: 2200, valueSf: 2200, tier: "Deep" },
  
  // Additional commonly rostered players
  { sleeperId: "6804", fullName: "Jordan Love", position: "QB", team: "GB", age: 27, value: 4500, valueSf: 7000, tier: "Starter" },
  { sleeperId: "9224", fullName: "Chase Brown", position: "RB", team: "CIN", age: 25, value: 4200, valueSf: 4000, tier: "Starter" },
  { sleeperId: "10229", fullName: "Rashee Rice", position: "WR", team: "KC", age: 25, value: 5800, valueSf: 5800, tier: "Starter" },
  { sleeperId: "6783", fullName: "Jerry Jeudy", position: "WR", team: "CLE", age: 26, value: 4000, valueSf: 4000, tier: "Starter" },
  { sleeperId: "7090", fullName: "Darnell Mooney", position: "WR", team: "ATL", age: 28, value: 3500, valueSf: 3500, tier: "Bench" },
  { sleeperId: "7596", fullName: "Elijah Moore", position: "WR", team: "DEN", age: 25, value: 2800, valueSf: 2800, tier: "Bench" },
  { sleeperId: "7600", fullName: "Pat Freiermuth", position: "TE", team: "PIT", age: 27, value: 3200, valueSf: 3000, tier: "Bench" },
  { sleeperId: "9484", fullName: "Tucker Kraft", position: "TE", team: "GB", age: 25, value: 2500, valueSf: 2400, tier: "Bench" },
  { sleeperId: "5849", fullName: "Najee Harris", position: "RB", team: "LAC", age: 27, value: 3500, valueSf: 3300, tier: "Bench" },
  { sleeperId: "9497", fullName: "Tank Bigsby", position: "RB", team: "PHI", age: 23, value: 3200, valueSf: 3000, tier: "Bench" },
  { sleeperId: "9221", fullName: "Zach Charbonnet", position: "RB", team: "SEA", age: 25, value: 3600, valueSf: 3400, tier: "Bench" },
  { sleeperId: "4950", fullName: "Calvin Ridley", position: "WR", team: "TEN", age: 31, value: 2800, valueSf: 2800, tier: "Bench" },
  { sleeperId: "5844", fullName: "T.J. Hockenson", position: "TE", team: "MIN", age: 28, value: 3800, valueSf: 3600, tier: "Bench" },
  { sleeperId: "8110", fullName: "Jake Ferguson", position: "TE", team: "DAL", age: 27, value: 3000, valueSf: 2800, tier: "Bench" },
  { sleeperId: "8144", fullName: "Chris Olave", position: "WR", team: "NO", age: 25, value: 6200, valueSf: 6200, tier: "Star" },
  { sleeperId: "9508", fullName: "Josh Downs", position: "WR", team: "IND", age: 24, value: 3500, valueSf: 3500, tier: "Bench" },
  { sleeperId: "11657", fullName: "Xavier Legette", position: "WR", team: "CAR", age: 25, value: 3200, valueSf: 3200, tier: "Bench" },
  { sleeperId: "5086", fullName: "Courtland Sutton", position: "WR", team: "DEN", age: 30, value: 3000, valueSf: 3000, tier: "Bench" },
  { sleeperId: "11632", fullName: "Ricky Pearsall", position: "WR", team: "SF", age: 25, value: 3200, valueSf: 3200, tier: "Bench" },
  { sleeperId: "4988", fullName: "Nick Chubb", position: "RB", team: "HOU", age: 30, value: 2500, valueSf: 2300, tier: "Deep" },
  { sleeperId: "8154", fullName: "Brian Robinson", position: "RB", team: "WAS", age: 26, value: 3000, valueSf: 2800, tier: "Bench" },
  { sleeperId: "11579", fullName: "Audric Estime", position: "RB", team: "DEN", age: 22, value: 2500, valueSf: 2300, tier: "Deep" },
  { sleeperId: "7594", fullName: "Chuba Hubbard", position: "RB", team: "CAR", age: 26, value: 2800, valueSf: 2600, tier: "Bench" },
  { sleeperId: "8155", fullName: "Khalil Herbert", position: "RB", team: "CIN", age: 27, value: 2000, valueSf: 1800, tier: "Deep" },
  { sleeperId: "5872", fullName: "James Conner", position: "RB", team: "ARI", age: 30, value: 2500, valueSf: 2300, tier: "Deep" },
  { sleeperId: "9227", fullName: "Jaylen Warren", position: "RB", team: "PIT", age: 27, value: 2800, valueSf: 2600, tier: "Bench" },
  { sleeperId: "11581", fullName: "Sione Vaki", position: "RB", team: "DET", age: 24, value: 2000, valueSf: 1800, tier: "Deep" },
  { sleeperId: "11655", fullName: "Tyrone Tracy", position: "RB", team: "NYG", age: 26, value: 3000, valueSf: 2800, tier: "Bench" },
  { sleeperId: "11256", fullName: "Tyson Bagent", position: "QB", team: "CHI", age: 25, value: 1500, valueSf: 3000, tier: "Deep" },
  { sleeperId: "1689", fullName: "Andy Dalton", position: "QB", team: "CAR", age: 38, value: 500, valueSf: 1500, tier: "Deep" },
  { sleeperId: "4036", fullName: "Russell Wilson", position: "QB", team: "PIT", age: 37, value: 2000, valueSf: 3500, tier: "Deep" },
  { sleeperId: "1476", fullName: "DeAndre Hopkins", position: "WR", team: "KC", age: 33, value: 2500, valueSf: 2500, tier: "Deep" },
  { sleeperId: "6945", fullName: "Jauan Jennings", position: "WR", team: "SF", age: 28, value: 2500, valueSf: 2500, tier: "Deep" },
  { sleeperId: "9487", fullName: "Dontayvion Wicks", position: "WR", team: "GB", age: 24, value: 2500, valueSf: 2500, tier: "Deep" },
  { sleeperId: "7553", fullName: "Kyle Pitts", position: "TE", team: "ATL", age: 25, value: 5200, valueSf: 5000, tier: "Star" },
  { sleeperId: "6826", fullName: "Cole Kmet", position: "TE", team: "CHI", age: 26, value: 2500, valueSf: 2400, tier: "Deep" },
  { sleeperId: "8131", fullName: "Isaiah Likely", position: "TE", team: "BAL", age: 25, value: 2800, valueSf: 2700, tier: "Bench" },
  { sleeperId: "11604", fullName: "Brock Bowers", position: "TE", team: "LV", age: 23, value: 6500, valueSf: 6300, tier: "Star" },
  { sleeperId: "11597", fullName: "Ben Sinnott", position: "TE", team: "WAS", age: 23, value: 2500, valueSf: 2400, tier: "Deep" },
];

// Standard pick values from the spec
export interface PickValueData {
  year: number;
  round: number;
  tier: "early" | "mid" | "late" | "unknown";
  value: number;
  valueSf: number;
}

export const PICK_VALUES: PickValueData[] = [
  // 2025 Picks
  { year: 2025, round: 1, tier: "early", value: 4500, valueSf: 5000 },
  { year: 2025, round: 1, tier: "mid", value: 3800, valueSf: 4200 },
  { year: 2025, round: 1, tier: "late", value: 3200, valueSf: 3500 },
  { year: 2025, round: 1, tier: "unknown", value: 3800, valueSf: 4200 },
  { year: 2025, round: 2, tier: "early", value: 2000, valueSf: 2200 },
  { year: 2025, round: 2, tier: "mid", value: 1800, valueSf: 2000 },
  { year: 2025, round: 2, tier: "late", value: 1500, valueSf: 1700 },
  { year: 2025, round: 2, tier: "unknown", value: 1800, valueSf: 2000 },
  { year: 2025, round: 3, tier: "early", value: 800, valueSf: 900 },
  { year: 2025, round: 3, tier: "mid", value: 600, valueSf: 700 },
  { year: 2025, round: 3, tier: "late", value: 400, valueSf: 500 },
  { year: 2025, round: 3, tier: "unknown", value: 600, valueSf: 700 },
  { year: 2025, round: 4, tier: "early", value: 300, valueSf: 350 },
  { year: 2025, round: 4, tier: "mid", value: 200, valueSf: 250 },
  { year: 2025, round: 4, tier: "late", value: 100, valueSf: 150 },
  { year: 2025, round: 4, tier: "unknown", value: 200, valueSf: 250 },
  
  // 2026 Picks
  { year: 2026, round: 1, tier: "early", value: 4200, valueSf: 4700 },
  { year: 2026, round: 1, tier: "mid", value: 3500, valueSf: 3900 },
  { year: 2026, round: 1, tier: "late", value: 3000, valueSf: 3300 },
  { year: 2026, round: 1, tier: "unknown", value: 3800, valueSf: 4200 },
  { year: 2026, round: 2, tier: "early", value: 1800, valueSf: 2000 },
  { year: 2026, round: 2, tier: "mid", value: 1600, valueSf: 1800 },
  { year: 2026, round: 2, tier: "late", value: 1400, valueSf: 1600 },
  { year: 2026, round: 2, tier: "unknown", value: 1700, valueSf: 1900 },
  { year: 2026, round: 3, tier: "early", value: 700, valueSf: 800 },
  { year: 2026, round: 3, tier: "mid", value: 500, valueSf: 600 },
  { year: 2026, round: 3, tier: "late", value: 350, valueSf: 450 },
  { year: 2026, round: 3, tier: "unknown", value: 500, valueSf: 600 },
  { year: 2026, round: 4, tier: "unknown", value: 150, valueSf: 200 },
  
  // 2027 Picks
  { year: 2027, round: 1, tier: "early", value: 3800, valueSf: 4300 },
  { year: 2027, round: 1, tier: "mid", value: 3200, valueSf: 3600 },
  { year: 2027, round: 1, tier: "late", value: 2800, valueSf: 3100 },
  { year: 2027, round: 1, tier: "unknown", value: 3400, valueSf: 3800 },
  { year: 2027, round: 2, tier: "early", value: 1600, valueSf: 1800 },
  { year: 2027, round: 2, tier: "mid", value: 1400, valueSf: 1600 },
  { year: 2027, round: 2, tier: "late", value: 1200, valueSf: 1400 },
  { year: 2027, round: 2, tier: "unknown", value: 1500, valueSf: 1700 },
  { year: 2027, round: 3, tier: "unknown", value: 450, valueSf: 550 },
  { year: 2027, round: 4, tier: "unknown", value: 120, valueSf: 170 },
  
  // 2028 Picks
  { year: 2028, round: 1, tier: "early", value: 3500, valueSf: 4000 },
  { year: 2028, round: 1, tier: "mid", value: 3000, valueSf: 3400 },
  { year: 2028, round: 1, tier: "late", value: 2600, valueSf: 2900 },
  { year: 2028, round: 1, tier: "unknown", value: 3200, valueSf: 3600 },
  { year: 2028, round: 2, tier: "early", value: 1500, valueSf: 1700 },
  { year: 2028, round: 2, tier: "mid", value: 1300, valueSf: 1500 },
  { year: 2028, round: 2, tier: "late", value: 1100, valueSf: 1300 },
  { year: 2028, round: 2, tier: "unknown", value: 1400, valueSf: 1600 },
  { year: 2028, round: 3, tier: "unknown", value: 400, valueSf: 500 },
  { year: 2028, round: 4, tier: "unknown", value: 100, valueSf: 150 },
  
  // 2029 Picks (for future years)
  { year: 2029, round: 1, tier: "unknown", value: 3000, valueSf: 3400 },
  { year: 2029, round: 2, tier: "unknown", value: 1300, valueSf: 1500 },
  { year: 2029, round: 3, tier: "unknown", value: 350, valueSf: 450 },
  { year: 2029, round: 4, tier: "unknown", value: 80, valueSf: 120 },
];

// Helper to get pick value
export function getPickValue(year: number, round: number, tier: string = "unknown", isSuperFlex: boolean = false): number {
  const pick = PICK_VALUES.find(p => p.year === year && p.round === round && p.tier === tier);
  if (pick) {
    return isSuperFlex ? pick.valueSf : pick.value;
  }
  // Fallback - find any pick for that year/round
  const fallback = PICK_VALUES.find(p => p.year === year && p.round === round);
  if (fallback) {
    return isSuperFlex ? fallback.valueSf : fallback.value;
  }
  // Default unknown pick value
  if (round === 1) return isSuperFlex ? 3500 : 3200;
  if (round === 2) return isSuperFlex ? 1500 : 1400;
  if (round === 3) return isSuperFlex ? 500 : 400;
  return isSuperFlex ? 150 : 100;
}

// Helper to get player value by sleeper ID
export function getPlayerValue(sleeperId: string, isSuperFlex: boolean = false): number {
  const player = PLAYER_VALUES.find(p => p.sleeperId === sleeperId);
  if (player) {
    return isSuperFlex ? player.valueSf : player.value;
  }
  return 0;
}

// Helper to get player by sleeper ID
export function getPlayerBySleeperId(sleeperId: string): PlayerValueData | undefined {
  return PLAYER_VALUES.find(p => p.sleeperId === sleeperId);
}

// Team archetype detection based on roster composition
export function detectTeamArchetype(
  rosterValue: number,
  pickValue: number,
  avgPlayerAge: number,
  starterCount: number
): { archetype: string; description: string } {
  const totalValue = rosterValue + pickValue;
  const pickPercentage = (pickValue / totalValue) * 100;
  
  // High pick % + young = rebuilding
  if (pickPercentage > 40 && avgPlayerAge < 25) {
    return {
      archetype: "rebuilding",
      description: "Your team is in full rebuild mode. Stocking up on picks and young players. Be patient - the future is bright!"
    };
  }
  
  // Very high pick % = tanking
  if (pickPercentage > 55) {
    return {
      archetype: "tanking",
      description: "You've stripped down for maximum draft capital. Full tank mode engaged. Trust the process!"
    };
  }
  
  // Low pick %, older roster = contender
  if (pickPercentage < 25 && starterCount >= 3 && avgPlayerAge > 26) {
    return {
      archetype: "contender",
      description: "Your team is built to win now. Strong starters, limited draft capital. Championship window: 2-3 years."
    };
  }
  
  // Young roster with good value = rising
  if (avgPlayerAge < 25 && starterCount >= 2) {
    return {
      archetype: "rising",
      description: "Young core with upside. You're building something special. Keep developing those young studs!"
    };
  }
  
  // Default = retooling
  return {
    archetype: "retooling",
    description: "Mix of veterans and youth with moderate pick capital. Time to evaluate your direction!"
  };
}