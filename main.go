package main

import (
	"bufio"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

var author = "t.me/Bengamin_Button t.me/XillenAdapter"

type Transaction struct {
	ID          int       `json:"id"`
	Type        string    `json:"type"`
	Amount      float64   `json:"amount"`
	Description string    `json:"description"`
	Category    string    `json:"category"`
	Date        time.Time `json:"date"`
	Tags        []string  `json:"tags"`
}

type Budget struct {
	Category string  `json:"category"`
	Limit    float64 `json:"limit"`
	Spent    float64 `json:"spent"`
}

type FinancialBot struct {
	transactions []Transaction
	budgets      []Budget
	balance      float64
	income       float64
	expenses     float64
	nextID       int
}

type CryptoPrice struct {
	Symbol string  `json:"symbol"`
	Price  float64 `json:"price"`
	Change float64 `json:"change"`
}

func NewFinancialBot() *FinancialBot {
	return &FinancialBot{
		transactions: make([]Transaction, 0),
		budgets:      make([]Budget, 0),
		nextID:       1,
	}
}

func (fb *FinancialBot) addTransaction(transactionType, description, category string, amount float64) {
	transaction := Transaction{
		ID:          fb.nextID,
		Type:        transactionType,
		Amount:      amount,
		Description: description,
		Category:    category,
		Date:        time.Now(),
		Tags:        []string{},
	}

	fb.transactions = append(fb.transactions, transaction)
	fb.nextID++

	if transactionType == "income" {
		fb.income += amount
		fb.balance += amount
	} else {
		fb.expenses += amount
		fb.balance -= amount
	}

	fb.updateBudget(category, amount)

	fmt.Printf("Транзакция добавлена: %s %.2f руб.\n", description, amount)
}

func (fb *FinancialBot) updateBudget(category string, amount float64) {
	for i := range fb.budgets {
		if fb.budgets[i].Category == category {
			fb.budgets[i].Spent += amount
			break
		}
	}
}

func (fb *FinancialBot) setBudget(category string, limit float64) {
	for i := range fb.budgets {
		if fb.budgets[i].Category == category {
			fb.budgets[i].Limit = limit
			return
		}
	}

	fb.budgets = append(fb.budgets, Budget{
		Category: category,
		Limit:    limit,
		Spent:    0,
	})
}

func (fb *FinancialBot) getBalance() float64 {
	return fb.balance
}

func (fb *FinancialBot) getTransactions() []Transaction {
	return fb.transactions
}

func (fb *FinancialBot) getTransactionsByCategory(category string) []Transaction {
	var result []Transaction
	for _, t := range fb.transactions {
		if t.Category == category {
			result = append(result, t)
		}
	}
	return result
}

func (fb *FinancialBot) getTransactionsByDateRange(start, end time.Time) []Transaction {
	var result []Transaction
	for _, t := range fb.transactions {
		if t.Date.After(start) && t.Date.Before(end) {
			result = append(result, t)
		}
	}
	return result
}

func (fb *FinancialBot) getMonthlyReport() map[string]float64 {
	report := make(map[string]float64)
	now := time.Now()
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())

	for _, t := range fb.transactions {
		if t.Date.After(startOfMonth) {
			if t.Type == "income" {
				report["income"] += t.Amount
			} else {
				report["expenses"] += t.Amount
				report[t.Category] += t.Amount
			}
		}
	}

	report["balance"] = report["income"] - report["expenses"]
	return report
}

func (fb *FinancialBot) getBudgetStatus() []Budget {
	return fb.budgets
}

func (fb *FinancialBot) exportToCSV(filename string) error {
	file, err := os.Create(filename)
	if err != nil {
		return err
	}
	defer file.Close()

	writer := csv.NewWriter(file)
	defer writer.Flush()

	writer.Write([]string{"ID", "Type", "Amount", "Description", "Category", "Date"})

	for _, t := range fb.transactions {
		writer.Write([]string{
			strconv.Itoa(t.ID),
			t.Type,
			strconv.FormatFloat(t.Amount, 'f', 2, 64),
			t.Description,
			t.Category,
			t.Date.Format("2006-01-02 15:04:05"),
		})
	}

	return nil
}

func (fb *FinancialBot) importFromCSV(filename string) error {
	file, err := os.Open(filename)
	if err != nil {
		return err
	}
	defer file.Close()

	reader := csv.NewReader(file)
	records, err := reader.ReadAll()
	if err != nil {
		return err
	}

	for i, record := range records {
		if i == 0 {
			continue
		}

		if len(record) >= 6 {
			id, _ := strconv.Atoi(record[0])
			amount, _ := strconv.ParseFloat(record[2], 64)
			date, _ := time.Parse("2006-01-02 15:04:05", record[5])

			transaction := Transaction{
				ID:          id,
				Type:        record[1],
				Amount:      amount,
				Description: record[3],
				Category:    record[4],
				Date:        date,
			}

			fb.transactions = append(fb.transactions, transaction)

			if id >= fb.nextID {
				fb.nextID = id + 1
			}
		}
	}

	return nil
}

func (fb *FinancialBot) saveToFile(filename string) error {
	data, err := json.MarshalIndent(fb, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(filename, data, 0644)
}

func (fb *FinancialBot) loadFromFile(filename string) error {
	data, err := os.ReadFile(filename)
	if err != nil {
		return err
	}

	return json.Unmarshal(data, fb)
}

func (fb *FinancialBot) getCryptoPrices() ([]CryptoPrice, error) {
	resp, err := http.Get("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,litecoin&vs_currencies=usd&include_24hr_change=true")
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var data map[string]map[string]interface{}
	if err := json.Unmarshal(body, &data); err != nil {
		return nil, err
	}

	var prices []CryptoPrice
	for symbol, info := range data {
		price := info["usd"].(float64)
		change := info["usd_24h_change"].(float64)

		prices = append(prices, CryptoPrice{
			Symbol: strings.ToUpper(symbol),
			Price:  price,
			Change: change,
		})
	}

	return prices, nil
}

func (fb *FinancialBot) calculateSavingsGoal(current, target float64, monthlyContribution float64) int {
	if monthlyContribution <= 0 {
		return -1
	}

	months := int((target - current) / monthlyContribution)
	return months
}

func (fb *FinancialBot) getInvestmentAdvice() string {
	advice := []string{
		"Диверсифицируйте свой портфель между акциями, облигациями и недвижимостью",
		"Регулярно инвестируйте небольшие суммы для усреднения стоимости",
		"Не инвестируйте больше, чем можете позволить себе потерять",
		"Рассмотрите индексные фонды для долгосрочного инвестирования",
		"Создайте резервный фонд на 3-6 месяцев расходов",
		"Реинвестируйте дивиденды для ускорения роста",
		"Изучайте компании перед инвестированием",
		"Избегайте эмоциональных решений при торговле",
	}

	return advice[rand.Intn(len(advice))]
}

func (fb *FinancialBot) analyzeSpending() map[string]interface{} {
	analysis := make(map[string]interface{})

	categorySpending := make(map[string]float64)
	totalSpending := 0.0

	for _, t := range fb.transactions {
		if t.Type == "expense" {
			categorySpending[t.Category] += t.Amount
			totalSpending += t.Amount
		}
	}

	analysis["totalSpending"] = totalSpending
	analysis["categorySpending"] = categorySpending

	topCategory := ""
	maxSpending := 0.0
	for category, amount := range categorySpending {
		if amount > maxSpending {
			maxSpending = amount
			topCategory = category
		}
	}

	analysis["topCategory"] = topCategory
	analysis["topCategoryAmount"] = maxSpending

	return analysis
}

func main() {
	fmt.Println(author)
	fmt.Println("=== XILLEN FINANCE BOT ===")

	bot := NewFinancialBot()
	scanner := bufio.NewScanner(os.Stdin)

	for {
		fmt.Println("\n=== ГЛАВНОЕ МЕНЮ ===")
		fmt.Println("1. Добавить доход")
		fmt.Println("2. Добавить расход")
		fmt.Println("3. Показать баланс")
		fmt.Println("4. Показать транзакции")
		fmt.Println("5. Месячный отчёт")
		fmt.Println("6. Бюджет")
		fmt.Println("7. Анализ трат")
		fmt.Println("8. Криптовалюты")
		fmt.Println("9. Инвестиционные советы")
		fmt.Println("10. Экспорт/Импорт")
		fmt.Println("11. Сохранить/Загрузить")
		fmt.Println("0. Выход")

		fmt.Print("Выберите опцию: ")
		scanner.Scan()
		choice := strings.TrimSpace(scanner.Text())

		switch choice {
		case "1":
			addIncome(bot, scanner)
		case "2":
			addExpense(bot, scanner)
		case "3":
			showBalance(bot)
		case "4":
			showTransactions(bot, scanner)
		case "5":
			showMonthlyReport(bot)
		case "6":
			manageBudget(bot, scanner)
		case "7":
			showSpendingAnalysis(bot)
		case "8":
			showCryptoPrices(bot)
		case "9":
			showInvestmentAdvice(bot)
		case "10":
			exportImport(bot, scanner)
		case "11":
			saveLoad(bot, scanner)
		case "0":
			fmt.Println("До свидания!")
			return
		default:
			fmt.Println("Неверный выбор")
		}
	}
}

func addIncome(bot *FinancialBot, scanner *bufio.Scanner) {
	fmt.Print("Описание дохода: ")
	scanner.Scan()
	description := scanner.Text()

	fmt.Print("Сумма: ")
	scanner.Scan()
	amountStr := scanner.Text()
	amount, err := strconv.ParseFloat(amountStr, 64)
	if err != nil {
		fmt.Println("Неверная сумма")
		return
	}

	fmt.Print("Категория: ")
	scanner.Scan()
	category := scanner.Text()

	bot.addTransaction("income", description, category, amount)
}

func addExpense(bot *FinancialBot, scanner *bufio.Scanner) {
	fmt.Print("Описание расхода: ")
	scanner.Scan()
	description := scanner.Text()

	fmt.Print("Сумма: ")
	scanner.Scan()
	amountStr := scanner.Text()
	amount, err := strconv.ParseFloat(amountStr, 64)
	if err != nil {
		fmt.Println("Неверная сумма")
		return
	}

	fmt.Print("Категория: ")
	scanner.Scan()
	category := scanner.Text()

	bot.addTransaction("expense", description, category, amount)
}

func showBalance(bot *FinancialBot) {
	fmt.Printf("Текущий баланс: %.2f руб.\n", bot.getBalance())
	fmt.Printf("Доходы: %.2f руб.\n", bot.income)
	fmt.Printf("Расходы: %.2f руб.\n", bot.expenses)
}

func showTransactions(bot *FinancialBot, scanner *bufio.Scanner) {
	fmt.Println("1. Все транзакции")
	fmt.Println("2. По категории")
	fmt.Println("3. За период")
	fmt.Print("Выберите опцию: ")
	scanner.Scan()
	choice := strings.TrimSpace(scanner.Text())

	switch choice {
	case "1":
		transactions := bot.getTransactions()
		for _, t := range transactions {
			fmt.Printf("[%s] %s: %.2f руб. (%s)\n",
				t.Date.Format("02.01.2006"), t.Description, t.Amount, t.Category)
		}
	case "2":
		fmt.Print("Введите категорию: ")
		scanner.Scan()
		category := scanner.Text()
		transactions := bot.getTransactionsByCategory(category)
		for _, t := range transactions {
			fmt.Printf("[%s] %s: %.2f руб.\n",
				t.Date.Format("02.01.2006"), t.Description, t.Amount)
		}
	case "3":
		fmt.Print("Начальная дата (YYYY-MM-DD): ")
		scanner.Scan()
		startStr := scanner.Text()
		start, err := time.Parse("2006-01-02", startStr)
		if err != nil {
			fmt.Println("Неверный формат даты")
			return
		}

		fmt.Print("Конечная дата (YYYY-MM-DD): ")
		scanner.Scan()
		endStr := scanner.Text()
		end, err := time.Parse("2006-01-02", endStr)
		if err != nil {
			fmt.Println("Неверный формат даты")
			return
		}

		transactions := bot.getTransactionsByDateRange(start, end)
		for _, t := range transactions {
			fmt.Printf("[%s] %s: %.2f руб. (%s)\n",
				t.Date.Format("02.01.2006"), t.Description, t.Amount, t.Category)
		}
	}
}

func showMonthlyReport(bot *FinancialBot) {
	report := bot.getMonthlyReport()
	fmt.Println("=== МЕСЯЧНЫЙ ОТЧЁТ ===")
	fmt.Printf("Доходы: %.2f руб.\n", report["income"])
	fmt.Printf("Расходы: %.2f руб.\n", report["expenses"])
	fmt.Printf("Баланс: %.2f руб.\n", report["balance"])

	fmt.Println("\nРасходы по категориям:")
	for category, amount := range report {
		if category != "income" && category != "expenses" && category != "balance" {
			fmt.Printf("  %s: %.2f руб.\n", category, amount)
		}
	}
}

func manageBudget(bot *FinancialBot, scanner *bufio.Scanner) {
	fmt.Println("1. Установить бюджет")
	fmt.Println("2. Показать статус бюджета")
	fmt.Print("Выберите опцию: ")
	scanner.Scan()
	choice := strings.TrimSpace(scanner.Text())

	switch choice {
	case "1":
		fmt.Print("Категория: ")
		scanner.Scan()
		category := scanner.Text()

		fmt.Print("Лимит: ")
		scanner.Scan()
		limitStr := scanner.Text()
		limit, err := strconv.ParseFloat(limitStr, 64)
		if err != nil {
			fmt.Println("Неверная сумма")
			return
		}

		bot.setBudget(category, limit)
		fmt.Printf("Бюджет для %s установлен: %.2f руб.\n", category, limit)

	case "2":
		budgets := bot.getBudgetStatus()
		fmt.Println("=== СТАТУС БЮДЖЕТА ===")
		for _, budget := range budgets {
			percentage := (budget.Spent / budget.Limit) * 100
			fmt.Printf("%s: %.2f / %.2f руб. (%.1f%%)\n",
				budget.Category, budget.Spent, budget.Limit, percentage)
		}
	}
}

func showSpendingAnalysis(bot *FinancialBot) {
	analysis := bot.analyzeSpending()
	fmt.Println("=== АНАЛИЗ ТРАТ ===")
	fmt.Printf("Общие траты: %.2f руб.\n", analysis["totalSpending"])
	fmt.Printf("Топ категория: %s (%.2f руб.)\n",
		analysis["topCategory"], analysis["topCategoryAmount"])

	fmt.Println("\nТраты по категориям:")
	categorySpending := analysis["categorySpending"].(map[string]float64)
	for category, amount := range categorySpending {
		fmt.Printf("  %s: %.2f руб.\n", category, amount)
	}
}

func showCryptoPrices(bot *FinancialBot) {
	fmt.Println("=== КУРСЫ КРИПТОВАЛЮТ ===")
	prices, err := bot.getCryptoPrices()
	if err != nil {
		fmt.Println("Ошибка получения курсов:", err)
		return
	}

	for _, price := range prices {
		changeStr := "+"
		if price.Change < 0 {
			changeStr = ""
		}
		fmt.Printf("%s: $%.2f (%s%.2f%%)\n",
			price.Symbol, price.Price, changeStr, price.Change)
	}
}

func showInvestmentAdvice(bot *FinancialBot) {
	fmt.Println("=== ИНВЕСТИЦИОННЫЕ СОВЕТЫ ===")
	advice := bot.getInvestmentAdvice()
	fmt.Println(advice)
}

func exportImport(bot *FinancialBot, scanner *bufio.Scanner) {
	fmt.Println("1. Экспорт в CSV")
	fmt.Println("2. Импорт из CSV")
	fmt.Print("Выберите опцию: ")
	scanner.Scan()
	choice := strings.TrimSpace(scanner.Text())

	switch choice {
	case "1":
		fmt.Print("Имя файла: ")
		scanner.Scan()
		filename := scanner.Text()
		if !strings.HasSuffix(filename, ".csv") {
			filename += ".csv"
		}

		err := bot.exportToCSV(filename)
		if err != nil {
			fmt.Println("Ошибка экспорта:", err)
		} else {
			fmt.Println("Экспорт завершён")
		}

	case "2":
		fmt.Print("Имя файла: ")
		scanner.Scan()
		filename := scanner.Text()

		err := bot.importFromCSV(filename)
		if err != nil {
			fmt.Println("Ошибка импорта:", err)
		} else {
			fmt.Println("Импорт завершён")
		}
	}
}

func saveLoad(bot *FinancialBot, scanner *bufio.Scanner) {
	fmt.Println("1. Сохранить")
	fmt.Println("2. Загрузить")
	fmt.Print("Выберите опцию: ")
	scanner.Scan()
	choice := strings.TrimSpace(scanner.Text())

	switch choice {
	case "1":
		fmt.Print("Имя файла: ")
		scanner.Scan()
		filename := scanner.Text()
		if !strings.HasSuffix(filename, ".json") {
			filename += ".json"
		}

		err := bot.saveToFile(filename)
		if err != nil {
			fmt.Println("Ошибка сохранения:", err)
		} else {
			fmt.Println("Сохранение завершено")
		}

	case "2":
		fmt.Print("Имя файла: ")
		scanner.Scan()
		filename := scanner.Text()

		err := bot.loadFromFile(filename)
		if err != nil {
			fmt.Println("Ошибка загрузки:", err)
		} else {
			fmt.Println("Загрузка завершена")
		}
	}
}
