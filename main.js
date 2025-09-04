const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const author = "t.me/Bengamin_Button t.me/XillenAdapter";

class XillenFinanceBot {
    constructor() {
        this.portfolios = new Map();
        this.transactions = [];
        this.marketData = new Map();
        this.config = {
            name: 'XillenFinanceBot',
            version: '2.0.0',
            currency: 'USD',
            defaultPortfolio: 'main',
            riskLevel: 'medium',
            autoSave: true,
            updateInterval: 300000
        };
        this.statistics = {
            portfoliosCreated: 0,
            transactionsProcessed: 0,
            totalValue: 0,
            startTime: Date.now()
        };
        this.loadData();
        this.setupDefaultPortfolios();
    }

    setupDefaultPortfolios() {
        if (this.portfolios.size === 0) {
            this.createPortfolio('main', 'Основной портфель', 'medium');
            this.createPortfolio('crypto', 'Криптовалютный портфель', 'high');
            this.createPortfolio('stocks', 'Акции', 'medium');
            this.createPortfolio('bonds', 'Облигации', 'low');
        }
    }

    createPortfolio(name, description, riskLevel) {
        const portfolio = {
            id: crypto.randomUUID(),
            name: name,
            description: description,
            riskLevel: riskLevel,
            assets: new Map(),
            totalValue: 0,
            totalCost: 0,
            profitLoss: 0,
            profitLossPercent: 0,
            createdAt: new Date().toISOString(),
            lastUpdated: new Date().toISOString()
        };
        
        this.portfolios.set(name, portfolio);
        this.statistics.portfoliosCreated++;
        this.saveData();
        
        console.log(`✅ Портфель создан: ${name}`);
        return portfolio;
    }

    addAsset(portfolioName, symbol, quantity, price, assetType = 'stock') {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            throw new Error('Портфель не найден');
        }

        const asset = {
            symbol: symbol,
            quantity: quantity,
            averagePrice: price,
            currentPrice: price,
            assetType: assetType,
            totalCost: quantity * price,
            currentValue: quantity * price,
            profitLoss: 0,
            profitLossPercent: 0,
            addedAt: new Date().toISOString()
        };

        if (portfolio.assets.has(symbol)) {
            const existingAsset = portfolio.assets.get(symbol);
            const totalQuantity = existingAsset.quantity + quantity;
            const totalCost = existingAsset.totalCost + asset.totalCost;
            existingAsset.quantity = totalQuantity;
            existingAsset.averagePrice = totalCost / totalQuantity;
            existingAsset.totalCost = totalCost;
            existingAsset.currentValue = totalQuantity * existingAsset.currentPrice;
            existingAsset.profitLoss = existingAsset.currentValue - existingAsset.totalCost;
            existingAsset.profitLossPercent = (existingAsset.profitLoss / existingAsset.totalCost) * 100;
        } else {
            portfolio.assets.set(symbol, asset);
        }

        this.updatePortfolioValue(portfolioName);
        this.addTransaction(portfolioName, 'buy', symbol, quantity, price);
        this.saveData();
        
        console.log(`✅ Актив добавлен: ${symbol} (${quantity} шт. по ${price})`);
    }

    removeAsset(portfolioName, symbol, quantity) {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            throw new Error('Портфель не найден');
        }

        const asset = portfolio.assets.get(symbol);
        if (!asset) {
            throw new Error('Актив не найден');
        }

        if (quantity >= asset.quantity) {
            portfolio.assets.delete(symbol);
        } else {
            asset.quantity -= quantity;
            asset.totalCost = asset.quantity * asset.averagePrice;
            asset.currentValue = asset.quantity * asset.currentPrice;
            asset.profitLoss = asset.currentValue - asset.totalCost;
            asset.profitLossPercent = (asset.profitLoss / asset.totalCost) * 100;
        }

        this.updatePortfolioValue(portfolioName);
        this.addTransaction(portfolioName, 'sell', symbol, quantity, asset.currentPrice);
        this.saveData();
        
        console.log(`✅ Актив продан: ${symbol} (${quantity} шт.)`);
    }

    updatePortfolioValue(portfolioName) {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            return;
        }

        let totalValue = 0;
        let totalCost = 0;

        for (const [symbol, asset] of portfolio.assets) {
            totalValue += asset.currentValue;
            totalCost += asset.totalCost;
            asset.profitLoss = asset.currentValue - asset.totalCost;
            asset.profitLossPercent = asset.totalCost > 0 ? (asset.profitLoss / asset.totalCost) * 100 : 0;
        }

        portfolio.totalValue = totalValue;
        portfolio.totalCost = totalCost;
        portfolio.profitLoss = totalValue - totalCost;
        portfolio.profitLossPercent = totalCost > 0 ? (portfolio.profitLoss / totalCost) * 100 : 0;
        portfolio.lastUpdated = new Date().toISOString();

        this.statistics.totalValue = Array.from(this.portfolios.values())
            .reduce((sum, p) => sum + p.totalValue, 0);
    }

    addTransaction(portfolioName, type, symbol, quantity, price) {
        const transaction = {
            id: crypto.randomUUID(),
            portfolioName: portfolioName,
            type: type,
            symbol: symbol,
            quantity: quantity,
            price: price,
            total: quantity * price,
            timestamp: new Date().toISOString()
        };

        this.transactions.push(transaction);
        this.statistics.transactionsProcessed++;
    }

    getPortfolio(portfolioName) {
        return this.portfolios.get(portfolioName);
    }

    getAllPortfolios() {
        return Array.from(this.portfolios.values());
    }

    getTransactionHistory(portfolioName = null, limit = 50) {
        let filteredTransactions = this.transactions;
        
        if (portfolioName) {
            filteredTransactions = this.transactions.filter(t => t.portfolioName === portfolioName);
        }
        
        return filteredTransactions
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, limit);
    }

    calculateRiskMetrics(portfolioName) {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            return null;
        }

        const assets = Array.from(portfolio.assets.values());
        const totalValue = portfolio.totalValue;
        
        if (assets.length === 0) {
            return {
                diversification: 0,
                concentration: 0,
                riskScore: 0
            };
        }

        const weights = assets.map(asset => asset.currentValue / totalValue);
        const diversification = 1 - weights.reduce((sum, weight) => sum + weight * weight, 0);
        
        const maxWeight = Math.max(...weights);
        const concentration = maxWeight;
        
        let riskScore = 0;
        for (const asset of assets) {
            const weight = asset.currentValue / totalValue;
            let assetRisk = 0;
            
            switch (asset.assetType) {
                case 'crypto':
                    assetRisk = 0.8;
                    break;
                case 'stock':
                    assetRisk = 0.6;
                    break;
                case 'bond':
                    assetRisk = 0.2;
                    break;
                case 'commodity':
                    assetRisk = 0.7;
                    break;
                default:
                    assetRisk = 0.5;
            }
            
            riskScore += weight * assetRisk;
        }

        return {
            diversification: Math.round(diversification * 100) / 100,
            concentration: Math.round(concentration * 100) / 100,
            riskScore: Math.round(riskScore * 100) / 100
        };
    }

    generatePortfolioReport(portfolioName) {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            return null;
        }

        const riskMetrics = this.calculateRiskMetrics(portfolioName);
        const assets = Array.from(portfolio.assets.values());
        
        const report = {
            portfolio: {
                name: portfolio.name,
                description: portfolio.description,
                riskLevel: portfolio.riskLevel,
                totalValue: portfolio.totalValue,
                totalCost: portfolio.totalCost,
                profitLoss: portfolio.profitLoss,
                profitLossPercent: portfolio.profitLossPercent,
                lastUpdated: portfolio.lastUpdated
            },
            assets: assets.map(asset => ({
                symbol: asset.symbol,
                quantity: asset.quantity,
                averagePrice: asset.averagePrice,
                currentPrice: asset.currentPrice,
                currentValue: asset.currentValue,
                profitLoss: asset.profitLoss,
                profitLossPercent: asset.profitLossPercent,
                weight: totalValue > 0 ? (asset.currentValue / portfolio.totalValue) * 100 : 0
            })),
            riskMetrics: riskMetrics,
            summary: {
                totalAssets: assets.length,
                topPerformer: assets.reduce((max, asset) => 
                    asset.profitLossPercent > max.profitLossPercent ? asset : max, assets[0]),
                worstPerformer: assets.reduce((min, asset) => 
                    asset.profitLossPercent < min.profitLossPercent ? asset : min, assets[0])
            }
        };

        return report;
    }

    rebalancePortfolio(portfolioName, targetWeights) {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            throw new Error('Портфель не найден');
        }

        const totalValue = portfolio.totalValue;
        const rebalanceTransactions = [];

        for (const [symbol, targetWeight] of Object.entries(targetWeights)) {
            const currentAsset = portfolio.assets.get(symbol);
            const targetValue = totalValue * targetWeight;
            
            if (currentAsset) {
                const currentValue = currentAsset.currentValue;
                const difference = targetValue - currentValue;
                
                if (Math.abs(difference) > totalValue * 0.01) {
                    const quantity = Math.abs(difference) / currentAsset.currentPrice;
                    const type = difference > 0 ? 'buy' : 'sell';
                    
                    rebalanceTransactions.push({
                        symbol: symbol,
                        type: type,
                        quantity: quantity,
                        value: Math.abs(difference)
                    });
                }
            }
        }

        return rebalanceTransactions;
    }

    simulatePortfolio(portfolioName, months, monthlyReturn, volatility) {
        const portfolio = this.portfolios.get(portfolioName);
        if (!portfolio) {
            return null;
        }

        const simulation = [];
        let currentValue = portfolio.totalValue;
        
        for (let month = 0; month <= months; month++) {
            const randomReturn = (Math.random() - 0.5) * volatility + monthlyReturn;
            currentValue *= (1 + randomReturn / 100);
            
            simulation.push({
                month: month,
                value: Math.round(currentValue * 100) / 100,
                return: Math.round(randomReturn * 100) / 100
            });
        }

        return simulation;
    }

    getStatistics() {
        const uptime = Date.now() - this.statistics.startTime;
        const hours = Math.floor(uptime / (1000 * 60 * 60));
        const minutes = Math.floor((uptime % (1000 * 60 * 60)) / (1000 * 60));
        
        return {
            ...this.statistics,
            uptime: `${hours}ч ${minutes}м`,
            totalPortfolios: this.portfolios.size,
            totalTransactions: this.transactions.length,
            totalAssets: Array.from(this.portfolios.values())
                .reduce((sum, p) => sum + p.assets.size, 0)
        };
    }

    showStatistics() {
        const stats = this.getStatistics();
        
        console.log(`\n📊 Статистика финансового бота:`);
        console.log(`   Автор: ${author}`);
        console.log(`   Время работы: ${stats.uptime}`);
        console.log(`   Портфелей создано: ${stats.portfoliosCreated}`);
        console.log(`   Транзакций обработано: ${stats.transactionsProcessed}`);
        console.log(`   Общая стоимость: $${stats.totalValue.toFixed(2)}`);
        console.log(`   Всего портфелей: ${stats.totalPortfolios}`);
        console.log(`   Всего активов: ${stats.totalAssets}`);
    }

    showMenu() {
        console.log(`\n💰 Xillen Finance Bot`);
        console.log(`👨‍💻 Автор: ${author}`);
        console.log(`\nОпции:`);
        console.log(`1. Создать портфель`);
        console.log(`2. Добавить актив`);
        console.log(`3. Продать актив`);
        console.log(`4. Показать портфель`);
        console.log(`5. Показать все портфели`);
        console.log(`6. История транзакций`);
        console.log(`7. Анализ рисков`);
        console.log(`8. Отчет по портфелю`);
        console.log(`9. Ребалансировка`);
        console.log(`10. Симуляция`);
        console.log(`11. Показать статистику`);
        console.log(`12. Экспорт данных`);
        console.log(`0. Выход`);
    }

    async run() {
        console.log(`${author}`);
        console.log(`💰 Xillen Finance Bot запущен`);
        
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
        
        const askQuestion = (question) => {
            return new Promise((resolve) => {
                rl.question(question, resolve);
            });
        };
        
        while (true) {
            this.showMenu();
            const choice = await askQuestion('\nВыберите опцию: ');
            
            try {
                switch (choice) {
                    case '1':
                        const name = await askQuestion('Имя портфеля: ');
                        const description = await askQuestion('Описание: ');
                        const riskLevel = await askQuestion('Уровень риска (low/medium/high): ');
                        this.createPortfolio(name, description, riskLevel);
                        break;
                        
                    case '2':
                        const portfolioName = await askQuestion('Имя портфеля: ');
                        const symbol = await askQuestion('Символ актива: ');
                        const quantity = parseFloat(await askQuestion('Количество: '));
                        const price = parseFloat(await askQuestion('Цена: '));
                        const assetType = await askQuestion('Тип актива (stock/crypto/bond/commodity): ');
                        this.addAsset(portfolioName, symbol, quantity, price, assetType);
                        break;
                        
                    case '3':
                        const sellPortfolio = await askQuestion('Имя портфеля: ');
                        const sellSymbol = await askQuestion('Символ актива: ');
                        const sellQuantity = parseFloat(await askQuestion('Количество: '));
                        this.removeAsset(sellPortfolio, sellSymbol, sellQuantity);
                        break;
                        
                    case '4':
                        const showPortfolio = await askQuestion('Имя портфеля: ');
                        const portfolio = this.getPortfolio(showPortfolio);
                        if (portfolio) {
                            console.log(`\n📊 Портфель: ${portfolio.name}`);
                            console.log(`   Описание: ${portfolio.description}`);
                            console.log(`   Уровень риска: ${portfolio.riskLevel}`);
                            console.log(`   Общая стоимость: $${portfolio.totalValue.toFixed(2)}`);
                            console.log(`   Общая стоимость покупки: $${portfolio.totalCost.toFixed(2)}`);
                            console.log(`   Прибыль/Убыток: $${portfolio.profitLoss.toFixed(2)} (${portfolio.profitLossPercent.toFixed(2)}%)`);
                            console.log(`   Активов: ${portfolio.assets.size}`);
                        } else {
                            console.log('❌ Портфель не найден');
                        }
                        break;
                        
                    case '5':
                        console.log('\n📊 Все портфели:');
                        this.getAllPortfolios().forEach((portfolio, index) => {
                            console.log(`${index + 1}. ${portfolio.name} - $${portfolio.totalValue.toFixed(2)} (${portfolio.profitLossPercent.toFixed(2)}%)`);
                        });
                        break;
                        
                    case '6':
                        const historyPortfolio = await askQuestion('Имя портфеля (или Enter для всех): ');
                        const limit = parseInt(await askQuestion('Количество записей (по умолчанию 20): ') || 20);
                        const history = this.getTransactionHistory(historyPortfolio || null, limit);
                        console.log('\n📜 История транзакций:');
                        history.forEach((tx, index) => {
                            console.log(`${index + 1}. ${tx.type.toUpperCase()} ${tx.symbol} - ${tx.quantity} по $${tx.price} (${tx.timestamp})`);
                        });
                        break;
                        
                    case '7':
                        const riskPortfolio = await askQuestion('Имя портфеля: ');
                        const riskMetrics = this.calculateRiskMetrics(riskPortfolio);
                        if (riskMetrics) {
                            console.log(`\n⚠️  Анализ рисков портфеля ${riskPortfolio}:`);
                            console.log(`   Диверсификация: ${(riskMetrics.diversification * 100).toFixed(2)}%`);
                            console.log(`   Концентрация: ${(riskMetrics.concentration * 100).toFixed(2)}%`);
                            console.log(`   Оценка риска: ${(riskMetrics.riskScore * 100).toFixed(2)}%`);
                        } else {
                            console.log('❌ Портфель не найден');
                        }
                        break;
                        
                    case '8':
                        const reportPortfolio = await askQuestion('Имя портфеля: ');
                        const report = this.generatePortfolioReport(reportPortfolio);
                        if (report) {
                            console.log(`\n📋 Отчет по портфелю ${report.portfolio.name}:`);
                            console.log(`   Общая стоимость: $${report.portfolio.totalValue.toFixed(2)}`);
                            console.log(`   Прибыль/Убыток: $${report.portfolio.profitLoss.toFixed(2)} (${report.portfolio.profitLossPercent.toFixed(2)}%)`);
                            console.log(`   Активов: ${report.summary.totalAssets}`);
                            console.log(`   Лучший актив: ${report.summary.topPerformer.symbol} (${report.summary.topPerformer.profitLossPercent.toFixed(2)}%)`);
                            console.log(`   Худший актив: ${report.summary.worstPerformer.symbol} (${report.summary.worstPerformer.profitLossPercent.toFixed(2)}%)`);
                        } else {
                            console.log('❌ Портфель не найден');
                        }
                        break;
                        
                    case '9':
                        const rebalancePortfolio = await askQuestion('Имя портфеля: ');
                        console.log('Введите целевые веса (например: BTC:0.4,ETH:0.3,AAPL:0.3):');
                        const weightsInput = await askQuestion('Веса: ');
                        const weights = {};
                        weightsInput.split(',').forEach(pair => {
                            const [symbol, weight] = pair.split(':');
                            weights[symbol.trim()] = parseFloat(weight);
                        });
                        const rebalance = this.rebalancePortfolio(rebalancePortfolio, weights);
                        console.log('\n🔄 Рекомендации по ребалансировке:');
                        rebalance.forEach(rec => {
                            console.log(`   ${rec.type.toUpperCase()} ${rec.symbol}: ${rec.quantity.toFixed(2)} шт. ($${rec.value.toFixed(2)})`);
                        });
                        break;
                        
                    case '10':
                        const simPortfolio = await askQuestion('Имя портфеля: ');
                        const months = parseInt(await askQuestion('Количество месяцев: '));
                        const monthlyReturn = parseFloat(await askQuestion('Средняя месячная доходность (%): '));
                        const volatility = parseFloat(await askQuestion('Волатильность (%): '));
                        const simulation = this.simulatePortfolio(simPortfolio, months, monthlyReturn, volatility);
                        if (simulation) {
                            console.log(`\n📈 Симуляция портфеля на ${months} месяцев:`);
                            simulation.forEach(point => {
                                console.log(`   Месяц ${point.month}: $${point.value.toFixed(2)} (${point.return.toFixed(2)}%)`);
                            });
                        } else {
                            console.log('❌ Портфель не найден');
                        }
                        break;
                        
                    case '11':
                        this.showStatistics();
                        break;
                        
                    case '12':
                        const filename = await askQuestion('Имя файла: ');
                        this.exportData(filename);
                        break;
                        
                    case '0':
                        console.log('👋 До свидания!');
                        rl.close();
                        return;
                        
                    default:
                        console.log('❌ Неверный выбор');
                }
            } catch (error) {
                console.log(`❌ Ошибка: ${error.message}`);
            }
        }
    }

    loadData() {
        try {
            if (fs.existsSync('finance_data.json')) {
                const data = JSON.parse(fs.readFileSync('finance_data.json', 'utf8'));
                
                if (data.portfolios) {
                    this.portfolios = new Map(Object.entries(data.portfolios));
                }
                
                if (data.transactions) {
                    this.transactions = data.transactions;
                }
                
                if (data.statistics) {
                    this.statistics = { ...this.statistics, ...data.statistics };
                }
                
                console.log('✅ Данные загружены');
            }
        } catch (error) {
            console.log('Ошибка загрузки данных:', error.message);
        }
    }

    saveData() {
        if (this.config.autoSave) {
            try {
                const data = {
                    portfolios: Object.fromEntries(this.portfolios),
                    transactions: this.transactions,
                    statistics: this.statistics,
                    config: this.config,
                    timestamp: new Date().toISOString()
                };
                
                fs.writeFileSync('finance_data.json', JSON.stringify(data, null, 2));
            } catch (error) {
                console.log('Ошибка сохранения данных:', error.message);
            }
        }
    }

    exportData(filename) {
        const data = {
            metadata: {
                author: author,
                timestamp: new Date().toISOString(),
                version: this.config.version
            },
            statistics: this.getStatistics(),
            portfolios: Object.fromEntries(this.portfolios),
            transactions: this.transactions,
            config: this.config
        };
        
        fs.writeFileSync(filename, JSON.stringify(data, null, 2));
        console.log(`✅ Данные экспортированы в ${filename}`);
    }
}

if (require.main === module) {
    const bot = new XillenFinanceBot();
    bot.run().catch(console.error);
}

module.exports = XillenFinanceBot;
