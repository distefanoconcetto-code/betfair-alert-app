const MIN_ODDS = 1.01;
const MAX_ODDS = 10.0;

function randomBetfairOdds() {
  const value = Math.random() * (MAX_ODDS - MIN_ODDS) + MIN_ODDS;
  return Number(value.toFixed(2));
}

let previousLay = null;

function printOdds() {
  const back = randomBetfairOdds();
  const lay = randomBetfairOdds();
  const timestamp = new Date().toISOString();
  const alertText = previousLay !== null && previousLay - lay >= 0.2 ? ' ALERT' : '';

  console.log(`${timestamp} - back ${back} - lay ${lay}${alertText}`);
  previousLay = lay;
}

console.log('Betfair Alert App started');
printOdds();
setInterval(printOdds, 1000);
