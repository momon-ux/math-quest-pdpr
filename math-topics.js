(() => {
  const labels = {
    numbers: ['Nombor Bulat', 'Whole Numbers'],
    operations: ['Operasi Asas', 'Basic Operations'],
    numbersOps: ['Nombor Bulat dan Operasi Asas', 'Whole Numbers and Operations'],
    fractions2: ['Pecahan dan Perpuluhan', 'Fractions and Decimals'],
    fractions: ['Pecahan, Perpuluhan dan Peratus', 'Fractions, Decimals and Percentages'],
    money: ['Wang', 'Money'],
    time: ['Masa dan Waktu', 'Time'],
    measurement: ['Ukuran dan Sukatan', 'Measurement'],
    space: ['Ruang', 'Shapes and Space'],
    coords: ['Koordinat', 'Coordinates'],
    ratio: ['Koordinat, Nisbah dan Kadaran', 'Coordinates, Ratio and Proportion'],
    data: ['Pengurusan Data', 'Data Handling'],
    probability: ['Pengurusan Data dan Kebolehjadian', 'Data Handling and Chance']
  };
  const senior = ['numbersOps','fractions','money','time','measurement','space','ratio'];
  const years = {
    1:['numbers','operations','money','time','measurement','space','data'],
    2:['numbers','operations','fractions2','money','time','measurement','space','data'],
    3:['numbers','operations','fractions','money','time','measurement','space','coords','data'],
    4:[...senior,'data'], 5:[...senior,'data'], 6:[...senior,'probability']
  };
  const limits = {1:'100',2:'1 000',3:'10 000'};
  const pick = (values) => values[Math.floor(Math.random() * values.length)];
  const rand = (min,max) => min + Math.floor(Math.random() * (max - min + 1));
  const label = (topic, year, language) => {
    const malay = language === 'ms';
    if (topic === 'numbers') return labels.numbers[malay ? 0 : 1] + (malay ? ' hingga ' : ' to ') + limits[year];
    return labels[topic]?.[malay ? 0 : 1] || '';
  };
  const blank = ' = ?';
  const format = (n) => typeof n === 'number' ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : n;
  function question(q, correct, wrong1, wrong2) {
    const answers = [correct, wrong1, wrong2].map(format);
    for (let i = answers.length - 1; i > 0; i--) {
      const j = rand(0, i);
      [answers[i], answers[j]] = [answers[j], answers[i]];
    }
    return {q, opts:answers, ans:answers.indexOf(format(correct))};
  }
  function numeric(q, correct, step = 1, unit = '') {
    const lower = correct - step;
    return question(q, format(correct) + unit, format(correct + step) + unit,
      format(lower >= 0 ? lower : correct + step * 2) + unit);
  }
  function numbers(year, tx) {
    const place = 10 ** (year - 1);
    const value = rand(12,86) * place + rand(0,place - 1);
    return numeric(tx('Nombor selepas ','Number after ') + format(value) + '?', value + 1);
  }
  function operations(year) {
    const scale = 10 ** Math.min(year - 1, 3);
    const a = rand(4,8), b = rand(2,4), big = rand(5,9) * scale, small = rand(1,5) * scale;
    const operation = pick(year === 1 ? ['add','subtract'] : year <= 3 ? ['add','subtract','multiply','divide'] :
      ['add','subtract','multiply','divide','mixed']);
    if (operation === 'add') return numeric(format(big) + ' + ' + format(small) + blank, big + small, Math.max(1, scale / 10));
    if (operation === 'subtract') return numeric(format(big) + ' − ' + format(small) + blank, big - small, Math.max(1, scale / 10));
    if (operation === 'multiply') return numeric((year <= 3 ? a : format(big)) + ' × ' + b + blank, (year <= 3 ? a : big) * b, b);
    if (operation === 'divide') return numeric(format(a * b * scale) + ' ÷ ' + b + blank, a * scale, scale);
    return numeric('(' + a + ' + ' + b + ') × ' + b + blank, (a + b) * b, b);
  }
  function fractions(year, tx) {
    const denominator = rand(5,9), a = rand(1,2), b = rand(1,2);
    if (year === 2 && Math.random() < .5) {
      const names = tx(['satu perdua','satu perempat','tiga perempat'], ['one half','one quarter','three quarters']);
      const answers = ['1/2','1/4','3/4'];
      const index = rand(0,2);
      return question(tx('Pilih pecahan ', 'Pick the fraction ') + names[index] + '.',
        answers[index],answers[(index+1)%3],answers[(index+2)%3]);
    }
    if (year === 2 || Math.random() < .33) {
      const value = rand(1,9), other = value % 9 + 1;
      return question(value + '/10 ' + tx('dalam perpuluhan?', 'as a decimal?'),
        '0.' + value, '0.0' + value, '0.' + other);
    }
    if (year === 3 || Math.random() < .5) {
      const value = rand(2,9) * 10;
      return question(value + '/100 ' + tx('sebagai peratus?', 'as a percentage?'),
        value + '%', value / 10 + '%', value * 10 + '%');
    }
    if (year === 6 && Math.random() < .5) {
      const x = rand(2,5);
      return numeric('1/2 ÷ 1/' + 2 * x + blank, x);
    }
    return question(a + '/' + denominator + ' + ' + b + '/' + denominator + blank,
      a + b + '/' + denominator, a + '/' + denominator, a + b + '/' + denominator * 2);
  }
  function money(year, tx) {
    if (year === 1) {
      const a = pick([5,10,20]), b = pick([5,10,20]);
      return numeric(a + ' sen + ' + b + ' sen' + blank, a + b, 5, ' sen');
    }
    if (year >= 5) {
      const amount = rand(2,8) * 10;
      const price = Math.round(amount * .9);
      return question(tx('Harga ', 'Price ') + 'RM' + amount + tx(', diskaun 10%. Bayar?', ', 10% discount. Pay?'),
        'RM' + price, 'RM' + (price - 5), 'RM' + (price + 5));
    }
    const a = rand(20,60), b = rand(4,18);
    return question('RM' + a + ' − RM' + b + blank, 'RM' + (a - b), 'RM' + (a - b + 2), 'RM' + (a - b - 2));
  }
  function time(year, tx) {
    if (year === 1) {
      const weekdays = tx(['Isnin','Selasa','Rabu','Khamis','Jumaat','Sabtu','Ahad'],
        ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']);
      const day = rand(0,6);
      return question(tx('Hari selepas ', 'Day after ') + weekdays[day] + '?',
        weekdays[(day + 1) % 7], weekdays[(day + 2) % 7], weekdays[(day + 6) % 7]);
    }
    if (year === 2) {
      const hour = rand(1,12), minutes = rand(1,5) * 10;
      return question(hour + tx(' jam ', ' hours ') + minutes + tx(' minit, dalam angka?', ' minutes, as a time?'),
        hour + ':' + minutes, (hour % 12 + 1) + ':' + minutes, hour + ':0' + minutes / 10);
    }
    if (year === 6) {
      const difference = rand(1,4), hour = rand(8,14);
      return numeric(tx('Kota B ', 'City B is ') + difference + tx(' jam di hadapan. Jika A pukul ', ' hours ahead. At A it is ') +
        hour + tx(':00, waktu B?', ':00. Time at B?'), hour + difference, 1, ':00');
    }
    const hours = rand(2,8);
    return numeric(hours + tx(' jam bersamaan?', ' hours equals?'), hours * 60, 20, ' min');
  }
  function measurement(year, tx) {
    const amount = rand(2,8);
    if (year === 1) {
      return question(tx('Pensel A ', 'Pencil A: ') + amount + tx(' klip, B ', ' clips, B: ') + (amount + 2) +
        tx(' klip. Mana lebih panjang?', ' clips. Which is longer?'), 'B', 'A', tx('Sama', 'Same'));
    }
    const [from,to,factor] = pick([['m','cm',100],['kg','g',1000],['L','mL',1000]]);
    return numeric(tx('Tukar ', 'Convert ') + amount + ' ' + from + ' → ' + to,
      amount * factor, factor / 10, ' ' + to);
  }
  function space(year, tx) {
    if (year <= 2) {
      const shapes = tx(['Segi tiga','Segi empat sama','Bulatan'], ['Triangle','Square','Circle']);
      const shape = rand(0,1);
      return question(tx('Bentuk dengan ', 'Shape with ') + (shape + 3) + tx(' sisi?', ' sides?'),
        shapes[shape], shapes[1 - shape], shapes[2]);
    }
    if (year === 3) {
      const [name,vertices] = pick([[tx('Prisma segi tiga','Triangular prism'),6],[tx('Kuboid','Cuboid'),8]]);
      return numeric(name + tx(': bilangan bucu?', ': number of vertices?'), vertices, 2);
    }
    if (year === 6) {
      const [shape,angle] = pick([[tx('segi tiga sama sisi','equilateral triangle'),60],[tx('segi empat sama','square'),90]]);
      return numeric(tx('Sudut pedalaman ', 'An interior angle of a ') + shape + '?', angle, 15, '°');
    }
    const side = rand(3,12);
    if (year === 5 && Math.random() < .5) {
      return numeric(tx('Isi padu kubus bersisi ', 'Volume of a cube with side ') + side + ' cm?', side ** 3, side ** 2, ' cm³');
    }
    return numeric(tx('Perimeter segi empat sama bersisi ', 'Perimeter of square with side ') + side + ' cm?', side * 4, 4, ' cm');
  }
  function coordinate(year, tx) {
    const x = rand(1,5), y = x + rand(1,4);
    if (year === 6) {
      const scale = rand(2,5);
      return numeric(tx('Jarak mengufuk A(', 'Horizontal distance A(') + x + ',2), B(' + y + ',2). 1 unit = ' + scale + ' m?',
        (y - x) * scale, scale, ' m');
    }
    if (year <= 4 || Math.random() < .5) {
      return question(tx('Mengufuk ', 'Across ') + x + tx(', mencancang ', ', up ') + y + tx('. Koordinat?', '. Coordinates?'),
        '(' + x + ', ' + y + ')', '(' + y + ', ' + x + ')', '(' + x + ', ' + x + ')');
    }
    const qty = rand(2,8), price = rand(2,5);
    return question('1 ' + tx('buku', 'book') + ' = RM' + price + '. ' + qty + ' ' + tx('buku?', 'books?'),
      'RM' + qty * price, 'RM' + (qty * price + price), 'RM' + (qty * price - price));
  }
  function data(year, tx) {
    const count = rand(2,6), other = count + 1;
    if (year <= 3) {
      return numeric(tx('Epal ', 'Apples ') + '●'.repeat(count) + tx(' · Oren ', ' · Oranges ') + '●'.repeat(other) +
        tx('. Bilangan epal?', '. Number of apples?'), count);
    }
    if (year === 4) {
      return numeric(tx('Isnin: ', 'Monday: ') + count + tx(' buku, Selasa: ', ' books, Tuesday: ') + other + tx('. Jumlah?', '. Total?'), count + other);
    }
    if (year === 6 && Math.random() < .5) {
      const [prompt,correct] = pick([
        [tx('Mendapat 7 pada dadu biasa?', 'Rolling 7 on a standard die?'),0],
        [tx('Mendapat nombor 1 hingga 6 pada dadu biasa?', 'Rolling 1 through 6 on a standard die?'),1],
        [tx('Mendapat 3 pada dadu biasa?', 'Rolling 3 on a standard die?'),2]
      ]);
      const terms = tx(['Mustahil','Pasti','Mungkin'], ['Impossible','Certain','Possible']);
      return question(prompt, terms[correct], terms[(correct + 1) % 3], terms[(correct + 2) % 3]);
    }
    if (year === 6) {
      return numeric(tx('Separuh carta pai mewakili ', 'Half a pie chart represents ') + count + tx(' murid. Jumlah murid?', ' pupils. Total pupils?'), count * 2, 2);
    }
    return numeric(tx('Min bagi ', 'Mean of ') + (count - 1) + ', ' + count + ', ' + other + '?', count);
  }
  const generators = {
    numbers, operations, numbersOps:(year, tx) => Math.random() < .5 ? numbers(year, tx) : operations(year),
    fractions2:fractions, fractions, money, time, measurement, space, coords:coordinate, ratio:coordinate,
    data, probability:data
  };
  function generate(year, topic, language) {
    if (!years[year]?.includes(topic)) return null;
    const tx = (ms,en) => language === 'ms' ? ms : en;
    return {...generators[topic](year,tx), tag:label(topic,year,language), year, topic};
  }
  window.MathBinaTopics = Object.freeze({
    forYear: (year) => [...(years[year] || [])],
    label, generate
  });
})();
